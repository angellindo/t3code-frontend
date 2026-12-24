#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKSPACE_DIR="$REPO_ROOT/.workspace/t3code"

TARGET_VERSION="${1:-}"
UPDATE_MANIFEST=0

if [[ -z "$TARGET_VERSION" || "$TARGET_VERSION" == "-h" || "$TARGET_VERSION" == "--help" ]]; then
  cat <<'EOF'
Usage: ./scripts/sync-upstream.sh <t3code-tag> [--update]

Checks whether all currently enabled feature patches apply cleanly against a new
upstream pingdotgg/t3code release tag (for example: v0.1.18).

Options:
  --update   Update `upstream.version` in features.json if every enabled feature passes.
EOF
  exit 0
fi

if [[ "${2:-}" == "--update" ]]; then
  UPDATE_MANIFEST=1
fi

CONFIG_JSON="$(node "$REPO_ROOT/scripts/lib/apply-features.mjs" config)"
UPSTREAM_REPO="$(node -e 'console.log(JSON.parse(process.argv[1]).upstream.repo)' "$CONFIG_JSON")"

mkdir -p "$(dirname "$WORKSPACE_DIR")"

if [[ ! -d "$WORKSPACE_DIR/.git" ]]; then
  echo "==> Cloning $UPSTREAM_REPO @ $TARGET_VERSION"
  git clone --depth 1 --branch "$TARGET_VERSION" "$UPSTREAM_REPO" "$WORKSPACE_DIR"
else
  echo "==> Fetching upstream tag $TARGET_VERSION"
  git -C "$WORKSPACE_DIR" reset --hard HEAD >/dev/null
  git -C "$WORKSPACE_DIR" clean -fd -e node_modules -e "apps/*/node_modules" -e "packages/*/node_modules" >/dev/null
  git -C "$WORKSPACE_DIR" fetch --depth 1 origin tag "$TARGET_VERSION"
  git -C "$WORKSPACE_DIR" checkout --detach FETCH_HEAD
fi

echo "==> Checking enabled features against $TARGET_VERSION"
if node "$REPO_ROOT/scripts/lib/apply-features.mjs" check --target "$WORKSPACE_DIR" --version "$TARGET_VERSION"; then
  echo
  echo "All enabled features apply cleanly against $TARGET_VERSION!"
  if [[ "$UPDATE_MANIFEST" -eq 1 ]]; then
    node -e '
      const fs = require("node:fs");
      const p = process.argv[1];
      const v = process.argv[2];
      const data = JSON.parse(fs.readFileSync(p, "utf8"));
      data.upstream.version = v;
      fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n", "utf8");
    ' "$REPO_ROOT/features.json" "$TARGET_VERSION"
    echo "Updated features.json -> upstream.version = $TARGET_VERSION"
  else
    echo "Run again with --update to save $TARGET_VERSION in features.json, then run ./scripts/build.sh --test"
  fi
else
  echo
  echo "One or more feature patches conflicted with $TARGET_VERSION."
  echo "Next steps:"
  echo "  1. If upstream T3 Code now includes a feature natively, disable it in features.json (or remove features/<id>/)."
  echo "  2. Otherwise, update the conflicting patch inside features/<id>/patches/ against .workspace/t3code."
  exit 1
fi
