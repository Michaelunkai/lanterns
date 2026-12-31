# Working on Lanterns

**Every update takes effect at once, also in sessions that are already running, and never needs a restart of the app.** This is a standing rule of the owner for anyone, person or Claude session, who changes this mod.

How it works: Claude Code reloads a mod in `~/.claude/skills` when its code changes ([environment variables](https://code.claude.com/docs/en/env-vars.md), `CLAUDE_CODE_PLUGIN_DIR_WATCH`). The install line puts the new files beside the old ones and then swaps `hooks/register.ts` in one move. In each session a fresh copy of the code loads and takes over from the one before.

To keep it so:

1. **The entry stays `hooks/register.ts`.** Everything else is imported from it. `release/build.sh` puts the imports into a folder of their own per version, so no session can load half an update.
2. **Only code.** Nothing in `plugin.json` or beside `hooks/` that a reload of the code does not apply, such as tools, MCP servers, skills or a types contract.
3. **What lives in a variable is lost at the switch.** If work under way depends on it, add it to `Live` in `register.ts`, write it in `keep` and read it back in `begin`.
4. **Two versions share the store for a while.** Add fields and new kinds of records; never rename, remove or give a new meaning to one that the version before still uses.
5. **A demand may be on its way while the copies change over.** Only the session's own conversation says whether it arrived. Do not send again on a guess.
6. **Raise the version** in `plugin.json` and in `register.ts`.
7. **Installed copies update themselves** from the signed release on `main` (`hooks/update.ts`): signed, checked file by file, swapped in one move, taken back if it does not load. The files are `release/latest.json` and `release/lanterns.json`, made by `release/sign.mjs` with the private key, which never goes into the repo. A change to the entry's place, to `PLACES` or to `KEY` cuts installed copies off.
8. **Release with `release/build.sh`.** It runs `release/check-live.sh`, which fails an update that would need a restart. Do not go round it.

Tests: `bun test ./bench/pause.sim.ts ./bench/live.sim.ts`, `bun bench/adds.ts 300`, and `claude plugin validate .`
