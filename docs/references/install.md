# Technical Reference: Fresh Installation on Any Machine

Execute Steps 1–8 in order when installing `t3code-frontend` on a machine.

## Step 1 — Detect OS & Runtime Topology
Identify the runtime environment:
- **macOS**: `uname -s` is `Darwin`.
- **Linux Desktop**: `uname -s` is `Linux` and `/proc/version` does **not** contain `Microsoft` / `WSL`.
- **WSL + Windows T3 Code Desktop**: `uname -s` is `Linux` and `/proc/version` contains `Microsoft` / `WSL` (or `wslpath` exists).
- **Windows Native**: PowerShell / `OS=Windows_NT`.

## Step 2 — Ensure a Persistent Repository Location
T3 Code Desktop validates `realPath` and reloads `dist/index.html` on every launch.
- If not already inside a permanent clone (e.g., currently in `/tmp` or a disposable scratch directory):
  - **Linux / macOS / WSL**:
    ```bash
    git clone git@github.com:angellindo/t3code-frontend.git ~/t3code-frontend
    ```
    *(Fallback if SSH is not configured: `https://github.com/angellindo/t3code-frontend.git`.)*
  - **Windows PowerShell**:
    ```powershell
    git clone git@github.com:angellindo/t3code-frontend.git "$env:USERPROFILE\t3code-frontend"
    ```
- If the repo already exists at the permanent location and working tree is clean, run `git pull --ff-only`.

## Step 3 — Verify & Bootstrap Prerequisites (`git`, `node >= 22`, `vp`)

**Linux / macOS / WSL:**
```bash
[ -f "$HOME/.config/vite-plus/env" ] && source "$HOME/.config/vite-plus/env"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
[ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh"

git --version
node -v
vp --version
```
- Missing `vp` (Vite+):
  ```bash
  curl -fsSL https://vite.plus | bash
  source "$HOME/.config/vite-plus/env"
  ```
- Missing `node` or `< 22`: check `nvm` (`nvm install 22 && nvm use 22`) or use `vp env`.
- Missing `git`: install via package manager if possible without sudo prompts; otherwise report the missing requirement.

**Windows PowerShell:**
```powershell
git --version
node -v
vp --version
```
- Missing `vp`: `irm https://vite.plus/install.ps1 | iex` (refresh `PATH` afterward).

## Step 4 — Detect Installed T3 Code Version & Check Compatibility
Check the installed T3 Code version on the target machine:
- **CLI (any OS)**: `t3 --version`
- **macOS Desktop (fallback)**:
  ```bash
  defaults read "/Applications/T3 Code.app/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true
  ```
- **WSL (checking Windows host CLI fallback)**:
  ```bash
  cmd.exe /c "t3 --version" 2>/dev/null || true
  ```

Normalize to a leading-`v` git tag (e.g., `0.1.17` → `v0.1.17`) and compare against `upstream.version` in `features.json`:
1. **Matches `features.json`**: proceed to Step 5.
2. **Installed version differs** (e.g., `v0.1.18`):
   - Test patches first: `./scripts/sync-upstream.sh v0.1.18`
   - If all enabled features report `[PASS]`, build with `--version v0.1.18` (or store `T3CODE_VERSION=v0.1.18` in local `.env`).
   - If any feature reports `[FAIL]`, follow [`upgrade.md`](upgrade.md) before building.
3. **Version cannot be detected**: build with `features.json`'s default tag and state the built version clearly in the final handoff.

## Step 5 — Apply Requested Feature / Sub-Option Overrides
- For machine-local toggles, write `.env` (gitignored). See [`features.md`](features.md).
- Inspect the resolved configuration before building:
  ```bash
  node scripts/lib/apply-features.mjs status
  ```

## Step 6 — Run Build & Feature Unit Tests
- **Linux Desktop / macOS**:
  ```bash
  ./scripts/build.sh --test
  ```
- **WSL + Windows T3 Code Desktop**:
  - Preferred (enables reliable native NTFS file-watcher auto-reload in Windows Electron):
    ```bash
    WIN_USER="$(cmd.exe /c "echo %USERNAME%" 2>/dev/null | tr -d '\r\n')"
    ./scripts/build.sh --test --out "/mnt/c/Users/$WIN_USER/.t3code-frontend/dist"
    ```
  - Fallback (keeps `dist/` inside WSL):
    ```bash
    ./scripts/build.sh --test
    ```
    *(Remind the user to press `Ctrl+Shift+R` after future rebuilds over `\\wsl.localhost\...` UNC paths.)*
- **Windows Native (PowerShell)**:
  ```powershell
  .\scripts\build.ps1 -Test
  ```

## Step 7 — Verify Output Bundle
Confirm before replying:
1. `<dist>/index.html` exists and is non-empty.
2. `<dist>/assets/` contains compiled `.js` and `.css` bundles.
3. Feature tests exited with status `0`.

## Step 8 — Final Hand-Off to the User
Report concisely:
- Built T3 Code version and active features/options.
- The **exact absolute path** ready to paste (Windows format `C:\...` or `\\wsl.localhost\...` when using Windows T3 Code Desktop).
- The single activation action in T3 Code Desktop: **View → Use Custom Frontend…** → select `<dist path>`.
