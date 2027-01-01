#!/bin/bash
# Puts this source into the copy installed on this computer, unsigned, for trying it in the real app.
# The files of the version stand on the disk first; the entry is swapped last, in one move, as an update does it.
# V=<version> bash release/here.sh   (raises the number in plugin.json and register.ts first when V is given)
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); src=$(dirname "$here"); cd "$src"
D="${LANTERNS_HOME:-$HOME/.claude/skills/lanterns}"
if [ -n "${V:-}" ]; then
  sed -i -E "s/\"version\": \"[0-9.]+\"/\"version\": \"$V\"/" .claude-plugin/plugin.json
  sed -i -E "s/^const VERSION = '[0-9.]+'/const VERSION = '$V'/" hooks/register.ts
fi
v=$(sed -nE 's/.*"version": "([0-9.]+)".*/\1/p' .claude-plugin/plugin.json); n=v${v//./_}
grep -q "const VERSION = '$v'" hooks/register.ts || { echo "VERSION in register.ts is not $v" >&2; exit 1; }
t=$(mktemp -d); trap 'rm -r "$t"' EXIT; out="$t/lanterns"; mkdir -p "$out/hooks/$n"
cp -r .claude-plugin LICENSE NOTICES README.md "$out/"; rm -rf "$out/.claude-plugin/types"; cp hooks/hooks.json "$out/hooks/"
for f in hooks/*.ts; do [ "$f" = hooks/register.ts ] || cp "$f" "$out/hooks/$n/"; done
sed -E "s#from '\./#from './$n/#" hooks/register.ts > "$out/hooks/register.ts"
claude plugin validate "$out" > "$t/said" 2>&1 || { cat "$t/said" >&2; exit 1; }
(cd "$out" && find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs sha256sum > "$t/SUMS" && mv "$t/SUMS" SHA256SUMS)
if [ -n "${BACKUP:-}" ]; then b="$BACKUP/lanterns-$(date +%Y%m%d-%H%M%S)"; mkdir -p "$b"; cp -r "$D/." "$b/"; echo "backup: $b"; fi
mkdir -p "$D/hooks/$n"; cp "$out/hooks/$n/"* "$D/hooks/$n/"; cp "$out/README.md" "$out/SHA256SUMS" "$D/"
cp "$out/.claude-plugin/plugin.json" "$D/.claude-plugin/plugin.json.new"; mv "$D/.claude-plugin/plugin.json.new" "$D/.claude-plugin/plugin.json"
cp "$out/hooks/register.ts" "$D/hooks/register.ts.new"; mv "$D/hooks/register.ts.new" "$D/hooks/register.ts"
echo "installed $v"
