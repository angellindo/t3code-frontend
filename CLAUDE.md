# CLAUDE.md

@AGENTS.md

## Claude Code Behavior
- Follow all operating rules and behavioral invariants in [`AGENTS.md`](AGENTS.md).
- For any technical procedure (install, feature toggle/removal, upstream upgrade, or troubleshooting), invoke the `t3code-custom-frontend` skill (`.claude/skills/t3code-custom-frontend/SKILL.md`) and read only the matching guide under `docs/references/`.
- Execute all shell steps autonomously; only hand the user the final verified `dist` path for **View → Use Custom Frontend…**.
