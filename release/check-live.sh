#!/bin/bash
# Fails when an update would not take over by itself in sessions that are already running.
# Usage: check-live.sh <built folder>. BEFORE=<lanterns.zip of the version before>, by default the one last committed.
set -euo pipefail
out=$1; src=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); t=$(mktemp -d); trap 'rm -r "$t"' EXIT
no() { echo "This update would need a restart: $1" >&2; exit 1; }
[ "$(jq -c . "$out/hooks/hooks.json")" = '{"modules":["./register.ts"]}' ] || no "hooks.json changed. The entry has to stay hooks/register.ts."
extra=$(jq -r 'keys - ["name","version","description","author","homepage","repository","license","keywords","icon","engines"] | join(", ")' "$out/.claude-plugin/plugin.json")
[ -z "$extra" ] || no "plugin.json has $extra, which a reload of the code does not apply."
loose=$(cd "$out" && find . -type f ! -path './hooks/*' ! -path './.claude-plugin/plugin.json' ! -path './.claude-plugin/icon.png' ! -name LICENSE ! -name NOTICES ! -name README.md ! -name SHA256SUMS)
[ -z "$loose" ] || no "it brings files of another kind: $loose"
v=$(jq -r .version "$out/.claude-plugin/plugin.json"); grep -q "const VERSION = '$v'" "$out/hooks/register.ts" || no "VERSION in register.ts is not $v."
claude plugin validate "$out" > "$t/said" 2>&1 || { cat "$t/said" >&2; exit 1; }
if [ -n "${BEFORE:-}" ]; then cp "$BEFORE" "$t/old.zip"; else git -C "$src" show HEAD:lanterns.zip > "$t/old.zip" 2>/dev/null || no "the version before was not found. Set BEFORE to its lanterns.zip."; fi
unzip -q "$t/old.zip" -d "$t"; old=$t/lanterns/hooks
[ "$(jq -r .version "$t/lanterns/.claude-plugin/plugin.json")" != "$v" ] || no "the version number is still $v."
[ "$(jq -c .engines "$t/lanterns/.claude-plugin/plugin.json")" = "$(jq -c .engines "$out/.claude-plugin/plugin.json")" ] || no "it asks for another version of Claude Code, which open sessions do not have."
# Sessions on both versions use one store for a while: no kind of record may disappear.
kinds() { grep -rhoE "'[a-z]:'" "$1" | sort -u; }
gone=$(comm -23 <(kinds "$old") <(kinds "$out/hooks")); [ -z "$gone" ] || no "records of the kind $gone are no longer read."
cd "$src"; bun test ./bench/roster.sim.ts > "$t/said" 2>&1 || { tail -40 "$t/said" >&2; no "the panel would draw a session that no longer runs (bench/roster.sim.ts)."; }
cd "$src"; bun test ./bench/update.sim.ts > "$t/said" 2>&1 || { tail -40 "$t/said" >&2; no "a test in bench/update.sim.ts fails."; }
OLD=$old bun test ./bench/live.sim.ts > "$t/said" 2>&1 || { tail -40 "$t/said" >&2; no "a test in bench/live.sim.ts fails."; }
grep -q 'the version before to this one' "$src/bench/live.sim.ts"; echo "Updates live: $(grep -E ' pass$' "$t/said" | tr -d ' ' ) checks, from $(jq -r .version "$t/lanterns/.claude-plugin/plugin.json") to $v and on to the next."
