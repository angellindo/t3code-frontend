#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKSPACE_DIR="$REPO_ROOT/.workspace/t3code"
DIST_OUT="$REPO_ROOT/dist"

RUN_TESTS=0
CLEAN_WORKSPACE=0
VERSION_OVERRIDE=""
REFERENCE_REPO=""

usage() {
  cat <<'EOF'
Usage: ./scripts/build.sh [options]

Options:
  --version <tag>     Override T3 Code upstream version (defaults to features.json / .env)
  --out <dir>         Output directory for built dist bundle (defaults to ./dist)
  --test              Run unit tests for enabled custom features before building
  --clean             Delete .workspace/t3code and clone fresh before building
  --reference <path>  Optional local git clone to speed up initial clone
  -h, --help          Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)
      VERSION_OVERRIDE="$2"
      shift 2
      ;;
    --out)
      DIST_OUT="$2"
      shift 2
      ;;
    --test)
      RUN_TESTS=1
      shift
      ;;
    --clean)
      CLEAN_WORKSPACE=1
      shift
      ;;
    --reference)
      REFERENCE_REPO="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

# Load Vite+ and common Node version managers in non-interactive shells
if [[ -f "$HOME/.config/vite-plus/env" ]]; then
  # shellcheck disable=SC1090
  source "$HOME/.config/vite-plus/env"
fi
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [[ -s "$NVM_DIR/nvm.sh" ]]; then
    # shellcheck disable=SC1090
    source "$NVM_DIR/nvm.sh"
  elif [[ -d "$HOME/.volta/bin" ]]; then
    export PATH="$HOME/.volta/bin:$PATH"
  elif [[ -d "$HOME/.local/share/fnm" ]]; then
    export PATH="$HOME/.local/share/fnm:$PATH"
  fi
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: node (>= 22) is required. Install Node.js 22+ or Vite+ (https://viteplus.dev)." >&2
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [[ "$NODE_MAJOR" -lt 22 ]]; then
  echo "Error: Node.js 22+ is required (found v$(node -v))." >&2
  exit 1
fi
if ! command -v git >/dev/null 2>&1; then
  echo "Error: git is required." >&2
  exit 1
fi
if ! command -v vp >/dev/null 2>&1; then
  echo "Error: vp (Vite+) is required to build T3 Code web assets." >&2
  echo "Install Vite+: curl -fsSL https://vite.plus | bash" >&2
  exit 1
fi

CONFIG_ARGS=(config)
STATUS_ARGS=(status)
APPLY_ARGS=(apply --target "$WORKSPACE_DIR")
if [[ -n "$VERSION_OVERRIDE" ]]; then
  CONFIG_ARGS+=(--version "$VERSION_OVERRIDE")
  STATUS_ARGS+=(--version "$VERSION_OVERRIDE")
  APPLY_ARGS+=(--version "$VERSION_OVERRIDE")
fi

CONFIG_JSON="$(node "$REPO_ROOT/scripts/lib/apply-features.mjs" "${CONFIG_ARGS[@]}")"
UPSTREAM_REPO="$(node -e 'console.log(JSON.parse(process.argv[1]).upstream.repo)' "$CONFIG_JSON")"
UPSTREAM_VERSION="$(node -e 'console.log(JSON.parse(process.argv[1]).upstream.version)' "$CONFIG_JSON")"

echo "==> Custom Frontend Configuration"
node "$REPO_ROOT/scripts/lib/apply-features.mjs" "${STATUS_ARGS[@]}"
echo

if [[ "$CLEAN_WORKSPACE" -eq 1 && -d "$WORKSPACE_DIR" ]]; then
  echo "==> Cleaning $WORKSPACE_DIR"
  rm -rf "$WORKSPACE_DIR"
fi

mkdir -p "$(dirname "$WORKSPACE_DIR")"

if [[ ! -d "$WORKSPACE_DIR/.git" ]]; then
  echo "==> Cloning $UPSTREAM_REPO @ $UPSTREAM_VERSION"
  CLONE_ARGS=(clone --depth 1 --branch "$UPSTREAM_VERSION")
  if [[ -n "$REFERENCE_REPO" && -d "$REFERENCE_REPO/.git" ]]; then
    CLONE_ARGS+=(--reference-if-able "$REFERENCE_REPO")
  fi
  git "${CLONE_ARGS[@]}" "$UPSTREAM_REPO" "$WORKSPACE_DIR"
else
  CURRENT_TAG="$(git -C "$WORKSPACE_DIR" describe --tags --exact-match 2>/dev/null || true)"
  if [[ "$CURRENT_TAG" != "$UPSTREAM_VERSION" ]]; then
    echo "==> Switching workspace to $UPSTREAM_VERSION"
    git -C "$WORKSPACE_DIR" reset --hard HEAD >/dev/null
    git -C "$WORKSPACE_DIR" fetch --depth 1 origin tag "$UPSTREAM_VERSION"
    git -C "$WORKSPACE_DIR" checkout --detach FETCH_HEAD
  fi
fi

echo "==> Applying enabled features"
node "$REPO_ROOT/scripts/lib/apply-features.mjs" "${APPLY_ARGS[@]}"

LOCK_HASH_FILE="$WORKSPACE_DIR/.t3cf-lock.hash"
CUR_LOCK_HASH="$(sha256sum "$WORKSPACE_DIR/pnpm-lock.yaml" 2>/dev/null | awk '{print $1}' || shasum -a 256 "$WORKSPACE_DIR/pnpm-lock.yaml" | awk '{print $1}')"
PREV_LOCK_HASH="$(cat "$LOCK_HASH_FILE" 2>/dev/null || true)"

if [[ ! -d "$WORKSPACE_DIR/node_modules" || "$CUR_LOCK_HASH" != "$PREV_LOCK_HASH" ]]; then
  echo "==> Installing workspace dependencies (vp i)"
  (cd "$WORKSPACE_DIR" && vp i)
  printf '%s\n' "$CUR_LOCK_HASH" > "$LOCK_HASH_FILE"
fi

if [[ "$RUN_TESTS" -eq 1 ]]; then
  TEST_FILES="$(node -e 'console.log(JSON.parse(process.argv[1]).tests.join("\n"))' "$CONFIG_JSON")"
  if [[ -n "$TEST_FILES" ]]; then
    echo "==> Running enabled feature tests"
    while IFS= read -r test_file; do
      [[ -z "$test_file" ]] && continue
      REL_WEB_TEST="${test_file#apps/web/}"
      (cd "$WORKSPACE_DIR/apps/web" && vp test run --project unit "$REL_WEB_TEST")
    done <<< "$TEST_FILES"
  fi
fi

echo "==> Building @t3tools/web"
(cd "$WORKSPACE_DIR/apps/web" && vp build)

rm -rf "$DIST_OUT"
mkdir -p "$DIST_OUT"
cp -R "$WORKSPACE_DIR/apps/web/dist/." "$DIST_OUT/"

if [[ ! -s "$DIST_OUT/index.html" ]]; then
  echo "Error: build finished without a valid $DIST_OUT/index.html" >&2
  exit 1
fi

ABS_DIST_OUT="$(cd "$DIST_OUT" && pwd)"

echo
echo "Build complete!"
echo "  Output folder: $ABS_DIST_OUT"
if command -v wslpath >/dev/null 2>&1; then
  WIN_PATH="$(wslpath -w "$ABS_DIST_OUT" 2>/dev/null || true)"
  if [[ -n "$WIN_PATH" ]]; then
    echo "  Windows path:  $WIN_PATH"
  fi
fi
echo "  In T3 Code Desktop: View -> Use Custom Frontend... -> select the folder above"
