# T3 Code — Custom Frontend Modules

Modular, toggleable frontend enhancements for [T3 Code](https://github.com/pingdotgg/t3code) without maintaining a full fork of the desktop app.

Each feature lives in its own folder under `features/<id>/` (new files + minimal upstream patch) and is controlled declaratively via `features.json` or `.env`. If upstream T3 Code adopts a feature later—or you simply don't want it on a given machine—you can disable it with one line or delete its folder cleanly.

## Requirements
- **Git**
- **Node.js 22+**
- **Vite+ (`vp`)**: `curl -fsSL https://vite.plus | bash` (macOS/Linux/WSL) or see [viteplus.dev](https://viteplus.dev) for Windows.

## Quick Start

### Linux / macOS / WSL
```bash
git clone git@github.com:angellindo/t3code-frontend.git
cd t3code-frontend
./scripts/build.sh --test
```

### Windows (PowerShell)
```powershell
git clone git@github.com:angellindo/t3code-frontend.git
cd t3code-frontend
.\scripts\build.ps1 -Test
```

### Load in T3 Code Desktop
1. Open T3 Code Desktop (matching the base version in `features.json`, currently `v0.1.17`).
2. Go to **View → Use Custom Frontend…**
3. Select the generated `./dist` folder (on WSL, the build script prints the exact `\\wsl.localhost\...` path).
4. After future rebuilds, press **Ctrl+Shift+R** (or **Cmd+Shift+R** on macOS) in T3 Code to reload the updated bundle.

---

## Included Features

| Feature ID | Default | Summary |
| --- | --- | --- |
| [`collapsed-icon-rail`](features/collapsed-icon-rail/README.md) | `enabled` | Replaces the `0px` collapsed sidebar on desktop with a `56px` IconRail showing thread groups, live section counts, exact expanded order + provider logos in popovers, human-action alerts (`Alt+Shift+N`), fullscreen quiet mode, and footer utilities (`Back` swap on PRs/Issues). |

---

## Turning Features On / Off

### Option A: `.env` (machine-local, gitignored)
```bash
cp .env.example .env
```
Disable an entire feature (none of its files or patches are applied):
```dotenv
T3CF_FEATURE_COLLAPSED_ICON_RAIL=false
```
Or disable only specific sub-options:
```dotenv
T3CF_OPT_COLLAPSED_ICON_RAIL_URGENT_ALERTS=false
T3CF_OPT_COLLAPSED_ICON_RAIL_FULLSCREEN_QUIET_MODE=false
T3CF_OPT_COLLAPSED_ICON_RAIL_THEME_SAFE_COLORS=false
T3CF_OPT_COLLAPSED_ICON_RAIL_FOOTER_UTILITIES=false
```

### Option B: `features.json` (shared across machines)
Edit `features.<id>.enabled` or `features.<id>.options` in [`features.json`](features.json), then rebuild:
```bash
./scripts/build.sh
```

Check resolved state at any time:
```bash
node scripts/lib/apply-features.mjs status
```

---

## Upgrading When T3 Code Releases a New Version

Test all enabled features against a new official tag (for example `v0.1.18`):
```bash
./scripts/sync-upstream.sh v0.1.18
```
If all patches pass cleanly, update `features.json` and rebuild:
```bash
./scripts/sync-upstream.sh v0.1.18 --update
./scripts/build.sh --test
```

See [`AGENTS.md`](AGENTS.md) for step-by-step instructions designed for AI coding agents to disable, remove, upgrade, or add features.
