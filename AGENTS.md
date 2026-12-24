# AGENTS.md

## Role & Operating Mode
- **Agent-first repository:** Assume the user will not run setup or build commands manually. Execute installation, verification, feature toggling, upgrades, and cleanup autonomously from start to finish.
- **Minimal hand-off:** Ask the user to perform only the single T3 Code Desktop UI step (**View → Use Custom Frontend…**) once the verified bundle is ready, providing the exact absolute path to paste.
- **Progressive disclosure:** Keep this file behavioral. Before executing any technical procedure, read the relevant skill/reference document listed below.

## Behavioral Invariants
1. **Persistent install only:** Never leave the active repository or built `dist/` inside `/tmp` or a disposable scratch directory.
2. **Version alignment first:** Always check the machine's installed T3 Code version before building so the frontend matches the desktop/CLI contracts.
3. **Respect T3 Code boundaries:** Never edit `~/.t3/userdata`, Electron's internal `desktop-settings.json`, or start a backend against user data.
4. **Keep features isolated & removable:** Every custom capability must live under `features/<id>/` and leave zero diff when disabled. Never commit `apps/web/src/i18n/translations/*.json` in feature patches.
5. **Respect T3 Code UI standards:** Follow active theme tokens (no raw color classes), accessible inset focus rings, and never regress the expanded sidebar.
6. **Verify before reporting:** Always confirm tests pass and `<dist>/index.html` exists before handing off to the user.

## Skill & Reference Routing
Load the `t3code-custom-frontend` skill (`.agents/skills/t3code-custom-frontend/SKILL.md`) or read the specific reference directly:

| Task | Read Before Acting |
| --- | --- |
| Install or set up on a machine (Linux, macOS, WSL, Windows) | [`docs/references/install.md`](docs/references/install.md) |
| Disable a feature, toggle sub-options, remove, or add a feature | [`docs/references/features.md`](docs/references/features.md) |
| Upgrade to a newer T3 Code version / resolve patch conflicts | [`docs/references/upgrade.md`](docs/references/upgrade.md) |
| Fix build, tooling, version mismatch, or reload issues | [`docs/references/troubleshooting.md`](docs/references/troubleshooting.md) |
