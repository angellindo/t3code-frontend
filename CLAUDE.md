# CLAUDE.md

@AGENTS.md

## Mandatory Instructions for Claude Code

This repository is designed to be **installed, configured, updated, and maintained entirely by AI agents** (no manual setup by the user).

Before executing any command, follow **[`AGENTS.md`](AGENTS.md)** in full. Summary of non-negotiable rules:

1. **Install in a permanent folder** (`~/t3code-frontend` on Linux/macOS/WSL, `%USERPROFILE%\t3code-frontend` on Windows) — never in `/tmp` or a disposable scratch directory, because T3 Code Desktop reloads `dist/` by `realPath` on every restart.
2. **Match the machine's installed T3 Code version** (`t3 --version` or desktop app version) against `features.json`. If different, run `./scripts/sync-upstream.sh <tag>` first.
3. **Bootstrap missing tools automatically** (`source ~/.config/vite-plus/env`, `nvm` for Node 22+, or install Vite+ if missing) and run `./scripts/build.sh --test` (or `.\scripts\build.ps1 -Test` on Windows).
4. **On WSL + Windows T3 Code Desktop**, prefer exporting to a stable Windows NTFS path via `--out "/mnt/c/Users/<WinUser>/.t3code-frontend/dist"` so Electron's file watcher auto-reloads reliably on rebuilds; otherwise provide the `\\wsl.localhost\...` path and mention `Ctrl+Shift+R`.
5. **Never edit `~/.t3/userdata` or Electron's internal settings directly.** Finish by verifying `<dist>/index.html` exists and giving the user the exact path for **View → Use Custom Frontend…**.
6. **To disable a feature or sub-option**, edit `.env` (machine-local) or `features.json` (shared), verify with `node scripts/lib/apply-features.mjs status`, and rebuild. Never commit `apps/web/src/i18n/translations/*.json` in patches.
