# Technical Reference: Troubleshooting

| Symptom | Root Cause | Resolution |
| --- | --- | --- |
| `vp: command not found` | Non-interactive shell did not load Vite+ env | Run `source "$HOME/.config/vite-plus/env"` or install via `curl -fsSL https://vite.plus \| bash` (Windows: `irm https://vite.plus/install.ps1 \| iex`). |
| `node: command not found` or Node `< 22` | `nvm`/`fnm`/`volta` not sourced or outdated system Node | Source `$NVM_DIR/nvm.sh`, install/select Node 22+, or use `vp env`. |
| `sync-upstream.sh <tag>` reports `[FAIL]` | Upstream changed a patched file or adopted the feature | Check if upstream now includes the feature (disable/remove); otherwise adapt in `.workspace/t3code` and regenerate `features/<id>/patches/*.patch` (see [`upgrade.md`](upgrade.md)). |
| Blank screen or RPC errors after loading `dist/` | Bundle built against a different `upstream.version` than installed T3 Code Desktop | Detect installed `t3 --version`, run `./scripts/sync-upstream.sh <tag>`, and rebuild with matching `--version`. |
| Rebuilt changes do not reload automatically on WSL | Windows Electron file watcher missed changes over `\\wsl.localhost\...` UNC path | Rebuild with `--out "/mnt/c/Users/$WIN_USER/.t3code-frontend/dist"` or have the user press `Ctrl+Shift+R` in T3 Code Desktop. |
| T3 Code forgets custom frontend after restart | Installed inside `/tmp` or a deleted directory (`realPath` validation fails on startup) | Relocate to a persistent path (`~/t3code-frontend` or `C:\Users\<user>\.t3code-frontend\dist`), rebuild, and re-select via **View → Use Custom Frontend…**. |
| Corrupted `.workspace/t3code` state | Interrupted clone or failed manual edit | Run `./scripts/build.sh --clean --test` (Windows: `.\scripts\build.ps1 -Clean -Test`). |
