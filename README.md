# T3 Code — Custom Frontend Modules

Modular, toggleable frontend enhancements for [T3 Code](https://github.com/pingdotgg/t3code) without maintaining a full fork of the desktop application.

> **Agent-First Repository:** You do **not** need to install or configure this manually. Point your AI coding agent (Claude Code, Codex, Antigravity, etc.) at this repository—both [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md) contain the complete autonomous runbook to detect your OS and T3 Code version, install prerequisites, build the bundle, verify tests, and hand you the exact folder path for T3 Code Desktop.

---

## How to Use (via Any AI Agent)

Just point your agent to `git@github.com:angellindo/t3code-frontend.git` (or this cloned folder) with any of these prompts:

- **Install on a new machine (Linux, macOS, WSL, or Windows):**
  > *"Clona `git@github.com:angellindo/t3code-frontend.git`, sigue `AGENTS.md` e instala el custom frontend de T3 Code en esta máquina dejándolo listo para usar."*
- **Disable a feature on this machine only (without turning off the whole custom frontend):**
  > *"En `t3code-frontend`, apaga la feature `collapsed-icon-rail` en `.env` y recompila."*
- **Disable only one sub-behavior:**
  > *"En `t3code-frontend`, desactiva `fullscreenQuietMode` (o `urgentAlerts` / `themeSafeColors` / `footerUtilities`) de `collapsed-icon-rail` y recompila."*
- **Remove a feature completely (e.g., if upstream T3 Code ships it natively):**
  > *"Remueve completamente la feature `collapsed-icon-rail` de `t3code-frontend` siguiendo `AGENTS.md` y recompila."*
- **Update after T3 Code Desktop upgrades to a new version (e.g., `v0.1.18`):**
  > *"Sincroniza `t3code-frontend` con la versión `v0.1.18` de T3 Code siguiendo `AGENTS.md` y recompila."*

After the agent finishes, the only manual step in T3 Code Desktop is:
**View → Use Custom Frontend…** → select the exact `dist` path the agent gives you.

---

## Included Features

| Feature ID | Default | Sub-options | Summary |
| --- | --- | --- | --- |
| [`collapsed-icon-rail`](features/collapsed-icon-rail/README.md) | `enabled` | `urgentAlerts`, `fullscreenQuietMode`, `themeSafeColors`, `footerUtilities` | Replaces the `0px` collapsed sidebar on desktop with a `56px` IconRail showing thread groups, live section counts, exact expanded order + provider logos in popovers, human-action alerts (`Alt+Shift+N`), fullscreen quiet mode, and footer utilities (`Back` swap on PRs/Issues). |

---

## Repository Architecture

```text
t3code-frontend/
├── AGENTS.md                 # Complete autonomous runbook for AI agents
├── CLAUDE.md                 # Claude Code entrypoint (@AGENTS.md + core rules)
├── features.json             # Pinned upstream T3 Code tag + enabled features & options
├── .env.example              # Machine-local override template (.env / .env.local gitignored)
├── features/
│   └── collapsed-icon-rail/
│       ├── feature.json      # Feature metadata, defaultOptions, tests & patch list
│       ├── README.md         # Feature details & upstream file footprint
│       ├── files/            # New files copied verbatim into T3 Code
│       └── patches/          # Minimal git diff hooks into upstream files
└── scripts/
    ├── lib/apply-features.mjs # Deterministic feature & config engine (Node.js)
    ├── build.sh              # Linux / macOS / WSL build script (--test, --out, --version)
    ├── build.ps1             # Windows PowerShell build script (-Test, -Out, -Version)
    └── sync-upstream.sh      # Dry-run & upgrade helper against new T3 Code tags
```

---

## Technical Reference (Scripts & Overrides)

- **Precedence for configuration:** shell environment > `.env.local` > `.env` > `features.json`.
- **Inspect resolved config:** `node scripts/lib/apply-features.mjs status`
- **Build (Linux/macOS/WSL):** `./scripts/build.sh --test [--version v0.1.17] [--out /path/to/dist]`
- **Build (Windows PowerShell):** `.\scripts\build.ps1 -Test [-Version v0.1.17] [-Out C:\path\to\dist]`
- **Check compatibility with a newer T3 Code tag:** `./scripts/sync-upstream.sh v0.1.18 [--update]`
- **Requirements (auto-bootstrapped by agents per `AGENTS.md`):** Git, Node.js 22+, and Vite+ (`vp`).
