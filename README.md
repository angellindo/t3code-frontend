# T3 Code — Custom Frontend Modules

Modular, toggleable frontend enhancements for [T3 Code](https://github.com/pingdotgg/t3code) without maintaining a full fork of the desktop application.

![T3 Code Custom Frontend — Collapsed IconRail Preview](docs/assets/collapsed-icon-rail-preview.png)

> **Agent-First Repository:** You do **not** need to install or configure this manually. Point your AI coding agent (Claude Code, Codex, Antigravity, etc.) at this repository—[`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md) define the agent's behavior and route it to the `t3code-custom-frontend` skill and `docs/references/` technical guides to install prerequisites, match your T3 Code version, build & test the bundle, and hand you the exact folder path for T3 Code Desktop.

---

## How to Use (via Any AI Agent)

Point your agent to `git@github.com:angellindo/t3code-frontend.git` (or this cloned folder) with prompts like:

- **Install on a new machine (Linux, macOS, WSL, or Windows):**
  > *"Clone `git@github.com:angellindo/t3code-frontend.git` and install the T3 Code custom frontend on this machine so it is ready to use."*
- **Disable a feature on this machine only (without turning off the whole custom frontend):**
  > *"In `t3code-frontend`, disable the `collapsed-icon-rail` feature in `.env` and rebuild."*
- **Disable only one sub-behavior:**
  > *"In `t3code-frontend`, disable `fullscreenQuietMode` (or `urgentAlerts` / `themeSafeColors` / `footerUtilities`) for `collapsed-icon-rail` and rebuild."*
- **Remove a feature completely (e.g., if upstream T3 Code ships it natively):**
  > *"Permanently remove the `collapsed-icon-rail` feature from `t3code-frontend` and rebuild."*
- **Update after T3 Code Desktop upgrades to a new version (e.g., `v0.1.18`):**
  > *"Sync `t3code-frontend` with T3 Code `v0.1.18` and rebuild."*

After the agent finishes, the only manual step in T3 Code Desktop is:
**View → Use Custom Frontend…** → select the exact `dist` path the agent gives you.

---

## Included Features

| Feature ID | Default | Sub-options | Summary |
| --- | --- | --- | --- |
| [`collapsed-icon-rail`](features/collapsed-icon-rail/README.md) | `enabled` | `urgentAlerts`, `fullscreenQuietMode`, `themeSafeColors`, `footerUtilities` | Replaces the `0px` collapsed sidebar on desktop with a `56px` IconRail showing thread groups, live section counts, exact expanded order + provider logos in popovers, human-action alerts (`Alt+Shift+N`), fullscreen quiet mode, and footer utilities (`Back` swap on PRs/Issues). |

---

## Repository Layout

```text
t3code-frontend/
├── AGENTS.md                        # Behavioral rules & reference routing for AI agents
├── CLAUDE.md                        # Claude Code behavioral entrypoint (@AGENTS.md)
├── .agents/skills/t3code-custom-frontend/SKILL.md  # Skill for Codex / Antigravity / generic agents
├── .claude/skills/t3code-custom-frontend/SKILL.md  # Skill for Claude Code
├── docs/
│   ├── assets/collapsed-icon-rail-preview.png      # Real component preview for GitHub README
│   └── references/
│       ├── install.md               # End-to-end installation guide (Linux/macOS/WSL/Windows)
│       ├── features.md              # Toggle, sub-options, remove & add features
│       ├── upgrade.md               # Upgrade & patch sync against new T3 Code versions
│       └── troubleshooting.md       # Common issues & fixes
├── features.json                    # Pinned upstream T3 Code tag + enabled features & options
├── .env.example                     # Machine-local override template (.env / .env.local gitignored)
├── features/
│   └── collapsed-icon-rail/
│       ├── feature.json             # Feature metadata, defaultOptions, tests & patch list
│       ├── README.md                # Feature details & upstream file footprint
│       ├── files/                   # New files copied verbatim into T3 Code
│       └── patches/                 # Minimal git diff hooks into upstream files
└── scripts/
    ├── lib/apply-features.mjs       # Deterministic feature & config engine (Node.js)
    ├── build.sh                     # Linux / macOS / WSL build script (--test, --out, --version)
    ├── build.ps1                    # Windows PowerShell build script (-Test, -Out, -Version)
    └── sync-upstream.sh             # Dry-run & upgrade helper against new T3 Code tags
```
