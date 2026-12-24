param(
  [string]$Version = "",
  [string]$Out = "",
  [switch]$Test,
  [switch]$Clean,
  [string]$Reference = ""
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Resolve-Path (Join-Path $ScriptDir "..")
$WorkspaceDir = Join-Path $RepoRoot ".workspace\t3code"
$DistOut = if ($Out -ne "") { $Out } else { Join-Path $RepoRoot "dist" }
$ApplyScript = Join-Path $RepoRoot "scripts\lib\apply-features.mjs"

foreach ($cmd in @("node", "git", "vp")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "Required command '$cmd' was not found in PATH."
  }
}

$NodeMajor = [int](& node -p 'process.versions.node.split(".")[0]')
if ($NodeMajor -lt 22) {
  throw "Node.js 22+ is required (found $(& node -v))."
}

$ConfigArgs = @($ApplyScript, "config")
$StatusArgs = @($ApplyScript, "status")
$ApplyArgs = @($ApplyScript, "apply", "--target", $WorkspaceDir)
if ($Version -ne "") {
  $ConfigArgs += @("--version", $Version)
  $StatusArgs += @("--version", $Version)
  $ApplyArgs += @("--version", $Version)
}

$ConfigJson = & node @ConfigArgs | ConvertFrom-Json
$UpstreamRepo = $ConfigJson.upstream.repo
$UpstreamVersion = $ConfigJson.upstream.version

Write-Host "==> Custom Frontend Configuration"
& node @StatusArgs
Write-Host ""

if ($Clean -and (Test-Path $WorkspaceDir)) {
  Write-Host "==> Cleaning $WorkspaceDir"
  Remove-Item -Recurse -Force $WorkspaceDir
}

$WorkspaceParent = Split-Path -Parent $WorkspaceDir
if (-not (Test-Path $WorkspaceParent)) {
  New-Item -ItemType Directory -Force -Path $WorkspaceParent | Out-Null
}

if (-not (Test-Path (Join-Path $WorkspaceDir ".git"))) {
  Write-Host "==> Cloning $UpstreamRepo @ $UpstreamVersion"
  $CloneArgs = @("clone", "--depth", "1", "--branch", $UpstreamVersion)
  if ($Reference -ne "" -and (Test-Path (Join-Path $Reference ".git"))) {
    $CloneArgs += @("--reference-if-able", $Reference)
  }
  $CloneArgs += @($UpstreamRepo, $WorkspaceDir)
  & git @CloneArgs
} else {
  $CurrentTag = (& git -C $WorkspaceDir describe --tags --exact-match 2>$null)
  if ($CurrentTag -ne $UpstreamVersion) {
    Write-Host "==> Switching workspace to $UpstreamVersion"
    & git -C $WorkspaceDir reset --hard HEAD | Out-Null
    & git -C $WorkspaceDir fetch --depth 1 origin tag $UpstreamVersion
    & git -C $WorkspaceDir checkout --detach FETCH_HEAD
  }
}

Write-Host "==> Applying enabled features"
& node @ApplyArgs

$LockFile = Join-Path $WorkspaceDir "pnpm-lock.yaml"
$LockHashFile = Join-Path $WorkspaceDir ".t3cf-lock.hash"
$CurLockHash = (Get-FileHash -Algorithm SHA256 $LockFile).Hash
$PrevLockHash = if (Test-Path $LockHashFile) { (Get-Content $LockHashFile -Raw).Trim() } else { "" }

if (-not (Test-Path (Join-Path $WorkspaceDir "node_modules")) -or $CurLockHash -ne $PrevLockHash) {
  Write-Host "==> Installing workspace dependencies (vp i)"
  Push-Location $WorkspaceDir
  try {
    & vp i
  } finally {
    Pop-Location
  }
  Set-Content -Path $LockHashFile -Value $CurLockHash
}

if ($Test -and $ConfigJson.tests.Count -gt 0) {
  Write-Host "==> Running enabled feature tests"
  Push-Location (Join-Path $WorkspaceDir "apps\web")
  try {
    foreach ($TestFile in $ConfigJson.tests) {
      $RelTest = $TestFile -replace "^apps/web/", ""
      & vp test run --project unit $RelTest
    }
  } finally {
    Pop-Location
  }
}

Write-Host "==> Building @t3tools/web"
Push-Location (Join-Path $WorkspaceDir "apps\web")
try {
  & vp build
} finally {
  Pop-Location
}

if (Test-Path $DistOut) {
  Remove-Item -Recurse -Force $DistOut
}
New-Item -ItemType Directory -Force -Path $DistOut | Out-Null
Copy-Item -Recurse -Force (Join-Path $WorkspaceDir "apps\web\dist\*") $DistOut

$IndexHtml = Join-Path $DistOut "index.html"
if (-not (Test-Path $IndexHtml) -or (Get-Item $IndexHtml).Length -eq 0) {
  throw "Build finished without a valid $IndexHtml"
}
$AbsDistOut = (Resolve-Path $DistOut).Path

Write-Host ""
Write-Host "Build complete!"
Write-Host "  Output folder: $AbsDistOut"
Write-Host "  In T3 Code Desktop: View -> Use Custom Frontend... -> select the folder above"
