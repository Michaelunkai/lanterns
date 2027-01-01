#!/bin/bash
# Builds lanterns.zip and install.ps1.txt from this repo, and refuses an update that would need a restart.
# KEY=<the private release key> NEWS=<what is new, in a few words> bash release/build.sh   (without KEY: the install line alone)
# Then commit and push the files, put that commit's id in place of @COMMIT@ in install.ps1.txt, and push again.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); src=$(dirname "$here")
v=$(jq -r .version "$src/.claude-plugin/plugin.json"); n=v${v//./_}
t=$(mktemp -d); trap 'rm -r "$t"' EXIT; out="$t/lanterns"; mkdir -p "$out/hooks/$n"
cd "$src"; cp -r .claude-plugin LICENSE NOTICES README.md "$out/"; rm -rf "$out/.claude-plugin/types"; cp hooks/hooks.json "$out/hooks/"
# The entry keeps its place and holds the only change a session sees. The rest goes into a folder of this version,
# so all of it stands on the disk, checked, before the entry is swapped in one move.
for f in hooks/*.ts; do [ "$f" = hooks/register.ts ] || cp "$f" "$out/hooks/$n/"; done
sed -E "s#from '\./#from './$n/#" hooks/register.ts > "$out/hooks/register.ts"
bash "$here/check-live.sh" "$out"
cd "$out"; find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs sha256sum > "$t/SUMS"; mv "$t/SUMS" SHA256SUMS
cd "$t"; find lanterns -exec touch -d 2026-12-31T00:00:00Z {} +; find lanterns -type f | LC_ALL=C sort | TZ=UTC zip -X -q lanterns.zip -@
cp lanterns.zip "$src/lanterns.zip"
# The install line checks the package by its own SHA-256 and needs no key. Only what installed copies fetch by themselves is
# signed: without the key those two files stay as they are, and such a copy takes this version by running the line once.
if [ -n "${KEY:-}" ]; then node "$here/sign.mjs" "$out" "$KEY" "${NEWS:?what is new in a few words}" "$here"
else echo "No KEY: release/latest.json stays as it was, so installed copies do not fetch $v by themselves."; fi
sed -e "s/@VERSION@/$v/g" -e "s/@HASH@/$(sha256sum lanterns.zip | cut -d' ' -f1)/" "$here/line.template.ps1" > "$src/install.ps1.txt"
ls -l "$src/lanterns.zip" "$src/install.ps1.txt"
