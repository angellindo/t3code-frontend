# AGENTS.md — Managing `t3code-frontend`

This repository is a **modular overlay + patch layer** on top of official `pingdotgg/t3code` releases. It does **not** fork the full T3 Code application: instead, `scripts/build.sh` (or `scripts/build.ps1`) checks out the pinned upstream tag into `.workspace/t3code/`, applies only enabled features from `features/`, and builds `dist/` for **View → Use Custom Frontend…**.

Follow these exact procedures whenever the user asks to disable, toggle, remove, add, or upgrade a feature.

---

## 1. Disable a feature temporarily (keep code in repo)

Two ways — prefer editing `features.json` when the change should apply to all machines, or `.env` when it is local to one machine:

- **Shared (`features.json`)**: set `features.<feature-id>.enabled` to `false`.
- **Local (`.env`)**: set `T3CF_FEATURE_<UPPER_SNAKE_ID>=false` (e.g., `T3CF_FEATURE_COLLAPSED_ICON_RAIL=false`).

When disabled, `scripts/lib/apply-features.mjs` skips **all** files and patches for that feature — zero code from it enters the build.

Then rebuild:
```bash
./scripts/build.sh
```

---

## 2. Disable only a sub-option of a feature

Edit `features.<feature-id>.options.<optionName>` in `features.json` (or set `T3CF_OPT_<FEATURE>_<OPTION>=false` in `.env`), then rebuild with `./scripts/build.sh`.

Check current resolved configuration at any time with:
```bash
node scripts/lib/apply-features.mjs status
```

---

## 3. Permanently remove a feature (e.g., adopted by upstream T3 Code)

1. Delete its directory: `rm -rf features/<feature-id>`
2. Remove its key from `features` in `features.json`
3. Remove its commented examples from `.env.example` and update `README.md`
4. Rebuild and verify:
   ```bash
   ./scripts/build.sh --test
   ```

---

## 4. Upgrade to a newer T3 Code version

Run:
```bash
./scripts/sync-upstream.sh v0.1.18
```
- If every enabled feature reports `[PASS]`, run `./scripts/sync-upstream.sh v0.1.18 --update` and `./scripts/build.sh --test`.
- If a feature reports `[FAIL]`:
  - Check whether upstream T3 Code now ships that capability natively; if so, disable or remove the feature.
  - Otherwise, apply and adapt the feature's edits inside `.workspace/t3code`, regenerate its patch cleanly with:
    ```bash
    git -C .workspace/t3code diff -- <touched upstream files> > features/<id>/patches/001-<name>.patch
    ```
  - **Never include `apps/web/src/i18n/translations/*.json`** in patches (Vite's `@generaltranslation/compiler` compiles strings at build time without needing those noisy diffs).

---

## 5. Add a new custom frontend feature

Keep every feature isolated and removable:
1. Create `features/<new-id>/` with:
   - `feature.json` (follow `features/collapsed-icon-rail/feature.json`)
   - `README.md`
   - `files/` containing **new** files copied verbatim into `.workspace/t3code/`
   - `patches/` containing minimal `git diff` hooks into upstream files only where strictly necessary
2. Register `<new-id>` in `features.json` and document its `.env` overrides in `.env.example`.
3. Keep all UI code compatible with T3 Code's lint rules (`shadcn/no-raw-colors`, `t3code/no-outset-state-indicators`, `reactCompilerCoverage`) and verify with `./scripts/build.sh --test`.
