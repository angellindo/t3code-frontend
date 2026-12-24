# AGENTS.md — Autonomous Agent Runbook for `t3code-frontend`

> **Primary audience: AI coding agents.** Humans are not expected to run these commands manually. When a user points you to this repository to install, configure, update, disable, or remove custom T3 Code frontend features, execute the full procedure below end-to-end without asking the user to run shell commands.

---

## 0. Non-Negotiable Rules

1. **Always install in a persistent directory.** T3 Code Desktop stores the absolute `realPath` of `dist/` and reloads it on every launch. **Never** leave the final installation inside `/tmp`, a temporary scratch folder, or an ephemeral worktree. Use a permanent path such as `~/t3code-frontend` (Linux/macOS/WSL) or `%USERPROFILE%\t3code-frontend` (Windows).
2. **Match the machine's installed T3 Code version.** A custom frontend bundle must match the installed T3 Code Desktop / CLI release (for example `v0.1.17`) so RPC/contract schemas stay compatible. Always detect the installed version first.
3. **Never touch `~/.t3/userdata` or Electron's internal `desktop-settings.json` directly.** Do not overwrite T3 Code's private settings file or start a backend server against `~/.t3/userdata`. Once `dist/` is built and verified, guide the user through the single official UI step: **View → Use Custom Frontend…** with the exact absolute path ready to paste.
4. **Never commit `apps/web/src/i18n/translations/*.json` in feature patches.** Vite's `@generaltranslation/compiler` compiles strings at build time; committing `gt generate` output adds hundreds of thousands of noisy diff lines and breaks future upstream rebases.
5. **Respect T3 Code's frontend standards when adding or modifying features:**
   - Use theme tokens / CSS variables (never raw Tailwind palette classes like `text-emerald-400` in `.tsx` — T3 Code enforces `shadcn(no-raw-colors)`).
   - Use `focus-visible:ring-inset` alongside `focus-visible:ring-2` (`t3code(no-outset-state-indicators)`).
   - Never break the expanded sidebar or hardcode a single theme.
6. **Keep every feature isolated and removable.** New files go under `features/<id>/files/`; minimal hooks into upstream T3 Code go under `features/<id>/patches/`. Disabling a feature in `features.json` or `.env` must leave zero diff from that feature in `.workspace/t3code`.

---

## 1. Fresh Installation on Any Machine (Autonomous End-to-End Procedure)

When the user asks you to install this repository on their machine and leave it working, execute Steps 1 through 8 in order.

### Step 1 — Detect OS & Runtime Topology
Identify which environment you are running in:
- **macOS**: `uname -s` is `Darwin`.
- **Linux Desktop**: `uname -s` is `Linux` and `/proc/version` does **not** contain `Microsoft` / `WSL`.
- **WSL + Windows T3 Code Desktop**: `uname -s` is `Linux` and `/proc/version` contains `Microsoft` / `WSL` (or `wslpath` exists).
- **Windows Native**: PowerShell / `OS=Windows_NT`.

### Step 2 — Ensure a Persistent Repository Location
- If you are not already inside a permanent clone of this repo (for example, you are in `/tmp`, a scratch directory, or you have not cloned it yet):
  - **Linux / macOS / WSL**: clone into `~/t3code-frontend`:
    ```bash
    git clone git@github.com:angellindo/t3code-frontend.git ~/t3code-frontend
    ```
    *(If SSH is not configured on that machine, fall back to `https://github.com/angellindo/t3code-frontend.git`.)*
  - **Windows PowerShell**: clone into `$env:USERPROFILE\t3code-frontend`.
- If the repo already exists at the permanent location, check `git status` and run `git pull --ff-only` if clean.

### Step 3 — Verify & Bootstrap Prerequisites (`git`, `node >= 22`, `vp`)
Run a single check before building:

**Linux / macOS / WSL:**
```bash
# Load Vite+ and Node managers if installed in non-interactive shells
[ -f "$HOME/.config/vite-plus/env" ] && source "$HOME/.config/vite-plus/env"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
[ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh"

git --version
node -v
vp --version
```
- If **`vp` (Vite+) is missing**: install it automatically with:
  ```bash
  curl -fsSL https://vite.plus | bash
  source "$HOME/.config/vite-plus/env"
  ```
- If **`node` is missing or `< 22`**: check `nvm ls` (`nvm install 22 && nvm use 22`) or use Vite+'s managed runtime (`vp env`).
- If **`git` is missing**: report the missing prerequisite and install via the system package manager if available without sudo prompts (otherwise ask the user to install Git).

**Windows PowerShell:**
```powershell
git --version
node -v
vp --version
```
- If `vp` is missing: `irm https://vite.plus/install.ps1 | iex` (then refresh `PATH` or open a new shell environment).

### Step 4 — Detect Installed T3 Code Version & Check Compatibility
Determine the installed T3 Code version on the target machine before building:

- **CLI (any OS)**:
  ```bash
  t3 --version
  ```
- **macOS Desktop (if `t3` CLI is absent)**:
  ```bash
  defaults read "/Applications/T3 Code.app/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true
  ```
- **WSL (checking Windows T3 Code Desktop if `t3` is absent in WSL)**:
  ```bash
  cmd.exe /c "t3 --version" 2>/dev/null || true
  ```
- **Windows PowerShell**:
  ```powershell
  t3 --version
  ```

Normalize the detected version to a git tag with leading `v` (e.g., `0.1.17` → `v0.1.17`) and compare it with `upstream.version` in `features.json`:

1. **Matches `features.json`** (e.g., both `v0.1.17`): proceed directly to Step 5.
2. **Installed version is different/newer** (e.g., `v0.1.18`):
   - Test all enabled patches against that tag first:
     ```bash
     ./scripts/sync-upstream.sh v0.1.18
     ```
   - If every enabled feature reports **`[PASS]`**:
     - Build against that exact tag (`--version v0.1.18`, or save `T3CODE_VERSION=v0.1.18` in local `.env` so future rebuilds stay matched).
   - If a feature reports **`[FAIL]`**:
     - Inspect the failing patch against `.workspace/t3code` (which `sync-upstream.sh` already checked out at that tag).
     - Check whether upstream T3 Code now ships that feature natively. If yes, disable it in `.env` (`T3CF_FEATURE_<ID>=false`) and inform the user.
     - Otherwise, adapt the patch cleanly for that version (see Section 5) before building.
3. **Cannot detect T3 Code version**: build with the default version in `features.json` and mention in your final reply which version was built so the user can confirm it matches their Desktop app.

### Step 5 — Apply Any User-Requested Feature or Sub-Option Overrides
- If the user asked to turn off any feature or sub-option for this machine, write it to `.env` (never modify tracked `features.json` unless the user wants the change committed for all machines).
- Inspect resolved state before building:
  ```bash
  node scripts/lib/apply-features.mjs status
  ```

### Step 6 — Run the Build & Feature Tests
Choose the output location cleanly based on OS:

- **Linux Desktop / macOS**:
  ```bash
  ./scripts/build.sh --test
  ```
- **WSL + Windows T3 Code Desktop**:
  - **Best option for automatic reload on future rebuilds**: check whether a Windows user home exists under `/mnt/c/Users/<WinUser>` and build directly to a stable Windows NTFS folder so Electron's file watcher auto-reloads reliably:
    ```bash
    WIN_USER="$(cmd.exe /c "echo %USERNAME%" 2>/dev/null | tr -d '\r\n')"
    ./scripts/build.sh --test --out "/mnt/c/Users/$WIN_USER/.t3code-frontend/dist"
    ```
  - **Fallback** (if `/mnt/c/Users/<WinUser>` is unavailable or the user prefers keeping `dist/` inside WSL):
    ```bash
    ./scripts/build.sh --test
    ```
    Note: over `\\wsl.localhost\...` UNC paths, Electron's watcher often does not fire automatically — always remind the user to press `Ctrl+Shift+R` in T3 Code after future rebuilds.
- **Windows Native (PowerShell)**:
  ```powershell
  .\scripts\build.ps1 -Test
  ```

### Step 7 — Verify the Built Output
Before replying to the user, verify that:
1. `<dist>/index.html` exists and is non-empty.
2. `<dist>/assets/` exists and contains compiled `.js` and `.css` bundles.
3. Feature tests passed with exit code `0`.

### Step 8 — Final Hand-Off to the User
Give the user a short, crystal-clear message containing:
- The T3 Code version built against and which features/options are enabled.
- The **exact absolute path** to paste (for Windows/WSL, always give the Windows path like `C:\Users\<user>\.t3code-frontend\dist` or `\\wsl.localhost\Ubuntu\home\...\t3code-frontend\dist`).
- The single UI activation step in T3 Code Desktop:
  1. Open **View → Use Custom Frontend…**
  2. Select/paste `<exact dist path>` and confirm.
  3. *(On future rebuilds over WSL UNC paths, press `Ctrl+Shift+R` / `Cmd+Shift+R` to reload.)*

---

## 2. Disable a Feature Temporarily (Keep Code in Repo)

When the user says *"turn off `<feature>`"* or *"disable `<feature>`"*:

- **Local to this machine (`.env`, gitignored)**:
  ```dotenv
  T3CF_FEATURE_COLLAPSED_ICON_RAIL=false
  ```
- **Across all machines (`features.json`, committed)**: set `features["<feature-id>"].enabled` to `false`.

Verify with `node scripts/lib/apply-features.mjs status`, then rebuild with `./scripts/build.sh` (or `.\scripts\build.ps1`, using the same `--out` path if applicable).

When disabled, `apply-features.mjs` skips **all** `files/` and `patches/` for that feature — zero code from it enters the build.

---

## 3. Disable Only a Sub-Option of a Feature

Available sub-options are listed in each `features/<id>/feature.json` under `defaultOptions` and documented in `.env.example`.

- **Local (`.env`)**: e.g. `T3CF_OPT_COLLAPSED_ICON_RAIL_URGENT_ALERTS=false`
- **Shared (`features.json`)**: set `features["<id>"].options.<optionName>` to `false`

Verify with `node scripts/lib/apply-features.mjs status` and rebuild.

---

## 4. Permanently Remove a Feature (e.g., Adopted by Upstream T3 Code)

When the user says *"remove `<feature>` completely because T3 Code now includes it"*:

1. Delete its directory: `rm -rf features/<feature-id>`
2. Remove its key from `features` in `features.json`
3. Remove its commented examples from `.env.example` and update the table in `README.md`
4. Rebuild and verify:
   ```bash
   ./scripts/build.sh --test
   ```
5. Commit and push if the user wants the removal synced across machines.

---

## 5. Upgrade to a Newer Official T3 Code Version

When T3 Code Desktop updates (for example to `v0.1.18`):

```bash
./scripts/sync-upstream.sh v0.1.18
```
- **All `[PASS]`**:
  ```bash
  ./scripts/sync-upstream.sh v0.1.18 --update
  ./scripts/build.sh --test
  ```
- **One or more `[FAIL]`**:
  1. Inspect whether upstream T3 Code already implemented that feature natively — if so, disable or remove it.
  2. Otherwise, work inside `.workspace/t3code` (already checked out at the new tag), apply/adapt the changes, verify `vp run check` + tests in `.workspace/t3code/apps/web`, and regenerate the clean patch:
     ```bash
     git -C .workspace/t3code diff -- <upstream files listed in feature.json> \
       > features/<id>/patches/001-<name>.patch
     ```
  3. Copy any updated new files from `.workspace/t3code` back into `features/<id>/files/`.
  4. Never include `apps/web/src/i18n/translations/*.json` in any patch.
  5. Re-run `./scripts/sync-upstream.sh v0.1.18 --update` and `./scripts/build.sh --test`.

---

## 6. Add a New Modular Feature

1. Create `features/<new-id>/` containing:
   - `feature.json` (follow `features/collapsed-icon-rail/feature.json`)
   - `README.md`
   - `files/` — all brand-new files, mirrored at their exact relative path inside `pingdotgg/t3code`
   - `patches/` — minimal unified `git diff` hooks into upstream files only where strictly required
2. If the feature has toggleable sub-options, add a `<name>.config.ts` in `files/` and declare `configTarget` + `defaultOptions` in `feature.json` so `apply-features.mjs` injects resolved options at build time.
3. Register `<new-id>` in `features.json`, add commented env vars to `.env.example`, and document it in `README.md`.
4. Verify:
   - `./scripts/build.sh --test` succeeds with feature ON.
   - `T3CF_FEATURE_<ID>=false node scripts/lib/apply-features.mjs apply --target .workspace/t3code` leaves zero diff from `<new-id>`.

---

## 7. Troubleshooting Reference

| Symptom | Root Cause | Agent Fix |
| --- | --- | --- |
| `vp: command not found` | Non-interactive shell didn't load Vite+ env | `source "$HOME/.config/vite-plus/env"` or install via `curl -fsSL https://vite.plus \| bash` |
| `node: command not found` or Node < 22 | `nvm`/`fnm`/`volta` not sourced or old system Node | Source `$NVM_DIR/nvm.sh`, install/select Node 22+, or use `vp env` |
| Patch fails on `sync-upstream.sh <tag>` | Upstream modified a patched upstream file or adopted the feature | Check if upstream now has the feature (disable/remove); otherwise adapt in `.workspace/t3code` and regenerate `patches/*.patch` |
| T3 Code shows blank screen or RPC errors after loading `dist/` | Built against a different `upstream.version` than installed T3 Code Desktop | Detect installed `t3 --version`, run `sync-upstream.sh <tag>`, rebuild with matching `--version` |
| Changes don't show up after rebuild on WSL | Windows Electron file watcher missed changes over `\\wsl.localhost\...` | Build with `--out "/mnt/c/Users/$WIN_USER/.t3code-frontend/dist"` or have user press `Ctrl+Shift+R` |
| T3 Code forgets custom frontend after reboot | Repo/dist was created in `/tmp` or deleted | Reinstall into a permanent path (`~/t3code-frontend` or `C:\Users\<user>\.t3code-frontend\dist`) and re-select via **View → Use Custom Frontend…** |
