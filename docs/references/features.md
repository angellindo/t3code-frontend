# Technical Reference: Managing Features (Toggle, Remove, Add)

Configuration precedence: **shell env > `.env.local` > `.env` > `features.json`**.

Always inspect resolved state with:
```bash
node scripts/lib/apply-features.mjs status
```

---

## 1. Disable a Feature Temporarily (Keep Code in Repo)
- **Machine-local (`.env`, gitignored)**:
  ```dotenv
  T3CF_FEATURE_<UPPER_SNAKE_ID>=false
  # Example:
  T3CF_FEATURE_COLLAPSED_ICON_RAIL=false
  ```
- **Shared across all machines (`features.json`, tracked)**:
  Set `features["<feature-id>"].enabled` to `false`.

Rebuild afterward with `./scripts/build.sh` (or `.\scripts\build.ps1`, keeping the same `--out` path if used).
When disabled, `scripts/lib/apply-features.mjs` skips **all** `files/` and `patches/` for that feature — zero code from it enters `.workspace/t3code`.

---

## 2. Disable Only a Sub-Option of a Feature
Sub-options are defined in each `features/<id>/feature.json` under `defaultOptions` and documented in `.env.example`.

- **Machine-local (`.env`)**:
  ```dotenv
  T3CF_OPT_<UPPER_SNAKE_ID>_<UPPER_SNAKE_OPT>=false
  # Example:
  T3CF_OPT_COLLAPSED_ICON_RAIL_URGENT_ALERTS=false
  ```
- **Shared (`features.json`)**:
  Set `features["<id>"].options.<optionName>` to `false`.

Verify with `node scripts/lib/apply-features.mjs status` and rebuild.

---

## 3. Permanently Remove a Feature (e.g., Adopted Upstream)
1. Delete its directory:
   ```bash
   rm -rf features/<feature-id>
   ```
2. Remove `<feature-id>` from `features` in `features.json`.
3. Remove its commented env examples from `.env.example` and its row from `README.md`.
4. Rebuild and verify:
   ```bash
   ./scripts/build.sh --test
   ```

---

## 4. Add a New Modular Feature
1. Create `features/<new-id>/` with:
   - `feature.json` (follow `features/collapsed-icon-rail/feature.json`)
   - `README.md` (purpose, sub-options, upstream files touched)
   - `files/` — brand-new files at their exact relative paths inside `pingdotgg/t3code`
   - `patches/` — minimal unified `git diff` hooks into upstream files only where required
2. If the feature exposes sub-options:
   - Add a `<name>.config.ts` in `files/` with default values so the feature compiles standalone.
   - Declare `configTarget` (`file`, `exportName`, `typeName`) and `defaultOptions` in `feature.json` so `apply-features.mjs` injects resolved options at build time.
3. Register `<new-id>` in `features.json`, document env overrides in `.env.example`, and add a row to `README.md`.
4. Ensure compatibility with T3 Code's lint rules:
   - Theme tokens / CSS variables only (passes `shadcn(no-raw-colors)`).
   - `focus-visible:ring-inset` with `focus-visible:ring-2` (passes `t3code(no-outset-state-indicators)`).
   - Never touch `apps/web/src/i18n/translations/*.json` in patches.
5. Verify both states:
   - Enabled: `./scripts/build.sh --test` succeeds.
   - Disabled: `T3CF_FEATURE_<UPPER_SNAKE_ID>=false node scripts/lib/apply-features.mjs apply --target .workspace/t3code` leaves zero diff from `<new-id>`.
