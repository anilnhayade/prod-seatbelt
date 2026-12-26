#!/bin/sh
set -e
PHASE="${1:-pre}"
ROOT="${CLAUDE_PLUGIN_ROOT:-$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)}"
if [ -f "$ROOT/dist/cli/bundle.js" ]; then
  exec node "$ROOT/dist/cli/bundle.js" hook claude-code --phase "$PHASE"
fi
if command -v prod-seatbelt >/dev/null 2>&1; then
  exec prod-seatbelt hook claude-code --phase "$PHASE"
fi
exec npx --yes prod-seatbelt hook claude-code --phase "$PHASE"
