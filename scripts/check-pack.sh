#!/bin/sh
# Fail if npm would rewrite package.json, or if the packed tarball lacks the CLI.
# Uses npm 11.15.0, the same major line as the release workflow.
# Stage dry-run is what emits the bin auto-correct warning; pack alone does not.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

NPM="npx --yes npm@11.15.0"
PACK_LOG="$(mktemp)"
STAGE_LOG="$(mktemp)"
trap 'rm -f "$PACK_LOG" "$STAGE_LOG"' EXIT

$NPM pack --dry-run >"$PACK_LOG" 2>&1
cat "$PACK_LOG"

if ! grep -q 'bin/prod-seatbelt.js' "$PACK_LOG"; then
  echo "npm pack output does not list bin/prod-seatbelt.js"
  exit 1
fi

# Dry-run only. This does not stage or publish.
$NPM stage publish --dry-run --access public >"$STAGE_LOG" 2>&1 || {
  if ! grep -q 'requires you to be logged in' "$STAGE_LOG"; then
    cat "$STAGE_LOG"
    exit 1
  fi
}
cat "$STAGE_LOG"

if grep -E -q 'auto-corrected|invalid and removed|errors corrected' "$STAGE_LOG" "$PACK_LOG"; then
  echo "npm warned that package.json would be auto-corrected."
  exit 1
fi

$NPM pack >/dev/null
TARBALL="$(ls prod-seatbelt-*.tgz | head -n 1)"
if ! tar -tzf "$TARBALL" | grep -qx 'package/bin/prod-seatbelt.js'; then
  echo "Packed tarball is missing package/bin/prod-seatbelt.js"
  exit 1
fi

PACKED_BIN="$(tar -xOf "$TARBALL" package/package.json | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{const p=JSON.parse(s);process.stdout.write(String((p.bin && p.bin["prod-seatbelt"]) || ""));})')"
if [ "$PACKED_BIN" != "bin/prod-seatbelt.js" ]; then
  echo "Packed package.json bin is '$PACKED_BIN', expected bin/prod-seatbelt.js"
  exit 1
fi

echo "pack check ok: $TARBALL contains bin/prod-seatbelt.js"
