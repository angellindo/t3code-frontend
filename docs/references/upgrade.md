# Technical Reference: Upgrading to a Newer T3 Code Release

When T3 Code Desktop upgrades to a newer official release (e.g., `v0.1.18`), test all enabled features against the new tag first:

```bash
./scripts/sync-upstream.sh v0.1.18
```

## Case A — Every Enabled Feature Reports `[PASS]`
Save the new version in `features.json` (or `.env` for a single machine) and rebuild:
```bash
./scripts/sync-upstream.sh v0.1.18 --update
./scripts/build.sh --test
```

## Case B — One or More Features Report `[FAIL]`
`sync-upstream.sh` leaves `.workspace/t3code` checked out cleanly at the new tag so you can inspect it immediately.

For each failing feature `<id>`:
1. **Check whether upstream T3 Code now ships this feature natively.**
   - If yes: disable it in `.env` / `features.json` or permanently remove `features/<id>/` (see [`features.md`](features.md)).
2. **Otherwise, adapt the feature to the new upstream tag:**
   - Apply or port the feature's edits inside `.workspace/t3code`.
   - Run checks and tests inside `.workspace/t3code/apps/web`:
     ```bash
     vp run check
     vp test run --project unit <feature-test-file>
     ```
   - Regenerate the clean upstream patch covering **only** the upstream files declared in `features/<id>/feature.json` (`touchesUpstreamFiles`):
     ```bash
     git -C .workspace/t3code diff -- <upstream files> \
       > features/<id>/patches/001-<name>.patch
     ```
   - Copy any updated new files from `.workspace/t3code` back into `features/<id>/files/`.
   - **Never include `apps/web/src/i18n/translations/*.json`** in any patch.
3. **Re-verify cleanly from scratch:**
   ```bash
   ./scripts/sync-upstream.sh v0.1.18 --update
   ./scripts/build.sh --test
   ```
