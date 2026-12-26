#!/bin/sh
# Rebuild the README demo GIF/SVG from docs/demo.tape.
set -e
cd "$(dirname "$0")/.."
npm run build
vhs docs/demo.tape
# Also keep an asciinema cast of the same story for people who prefer a player.
if command -v asciinema >/dev/null 2>&1; then
  asciinema rec docs/demo.cast --overwrite --command "node dist/cli/bundle.js demo --pace"
fi
echo "Wrote docs/demo.gif, docs/demo.ascii.svg, and docs/demo.cast"
