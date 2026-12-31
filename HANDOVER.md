# Handover

State of Lanterns when its first builders stopped. Read `CONTRIBUTING.md` next: its first rule is the owner's.

`main` holds the published version, **0.9.2**. This branch holds newer work that is **not released and not fully tested**. Nothing here has run in the real app.

## What is on this branch

- **Source** (`hooks/`, `bench/`, `tests/`): 0.9.2 plus the live finish chart with percent (`hooks/race.ts`, `hooks/percent.ts`) and the limits read from the app's own figure (`hooks/limits.ts`). Types are clean. The simulated tests in `bench/` passed right after the two were merged (109). After that only the minutes in the chart were changed, to match the cards; the tests have not run since. It still carries the number 0.9.2: raise it before a release. `release/`, `lanterns.zip` and `install.ps1.txt` are those of the published 0.9.2 and do not match this source.
- **Patches** (`handover/patches/`), as their writers left them:

| Patch | Made on | State |
|---|---|---|
| `35-finish-chart.patch` | 0.9.1 | Already in this source |
| `25-live-limits.patch` | 0.9.1 | Already in this source |
| `28-29-go-on-and-revive.patch` | 0.9.2 | Not merged. Its writer's tests passed. The main files were read in part, not reviewed to the end |
| `30-answers-half-done.patch` | 0.9.1 | Not merged. 7 of its 9 tests pass; see its notes |

  Use `git apply --3way`; expect conflicts in `hooks/register.ts` and `hooks/view.ts`, mostly where both sides added lines.
- **Stand-in** (`handover/stand-in/`): a replacement for the app's test kit, used where mods are switched off. `picture.ts` draws the panel with made-up sessions as HTML and `shot.cjs` turns that into a picture (its paths may need adapting).

## Build and test

- `bun test ./bench/*.sim.ts --timeout 60000`: whole sessions, crashes, reloads, updates and presses, in a simulated app (`bench/world.ts`).
- `MOD=$PWD bun test --preload ./handover/stand-in/preload.ts ./tests`: drawing and the engine.
- `bun bench/adds.ts 300`: random added demands with crashes. `bun bench/clock.ts` and `bun bench/backtest.ts`: how far off the minutes are, on made-up work.
- `claude plugin validate .`
- Release only with `release/build.sh`. Installed copies fetch signed files from `main` by themselves, so a push to `main` with new release files reaches running sessions within minutes. The private signing key is not in this repo; without it no update is accepted. The owner's project keeps it.

**A pass here is not proof.** Several faults passed every simulated test and showed only in the real app: missing buttons, archived sessions, a lagging weekly figure, minutes that were far too low. Look at the real panel after every release. "Copy check" at its bottom, or `/lanterns check`, lists what has really worked on that computer.

## Unfinished

- Sessions going on until every step is done, and stuck ones revived: the patch above. Check before release that Stop, Pause, handoff and Archive always win, that a question or permission still waits for the owner, that a session without progress stops (it asks after 3 goes), that two panels never restart the same session, and that closed or archived sessions stay so.
- Answering and allowing from the panel: half done.
- The queue (how many sessions run at once, and in what order): not started here.
- Better estimates, taking in percentages and lengths a session states itself: not merged here.
- As many steps as each demand needs, with a final check: only the present short request to the session.
- The handoff button should pass the session's exact name to the command as a line `session name: <title>`.

## Known or likely wrong in 0.9.2

- The weekly figure can stand a point under the app's for a minute or two. It comes from the last answer's figures, which are cut to whole percents. The merged source asks the app itself instead.
- A long step or command with no stated length can still be judged far too short.
- Text was too small on a very wide panel. 0.9.2 widens the layout from 92 columns; not yet seen in the real app.
- Pause, handoff, alloff, handall, both archive buttons, and changes of model and effort have not been seen working in the real app.
- The limits' names in the app's answer were matched by pattern. Check them against a real answer.

## What the app does not allow

- **New code in the middle of a reply.** "The mod reloads when Claude's turn ends" ([create a mod](https://code.claude.com/docs/en/plugins/mods/create)). From 0.9.2 on, a session in a long reply instead shows a panel drawn by a session that has the newest version (`hooks/relay.ts`). Its own behaviour changes when the reply ends.
- **`import()` in a hooks module** is refused, so code cannot be loaded by hand either (same page).
- **A hook has 40 seconds of its own time.** Waiting inside a mods API call does not count, except the clock's sleep ([reference](https://code.claude.com/docs/en/plugins/mods/reference)).
- **Shared storage holds 4 MiB** in all ([API](https://code.claude.com/docs/en/plugins/mods/api)).
- **Not every question can be answered by a mod.** A permission can (`classic.PermissionRequest`, [hooks](https://code.claude.com/docs/en/hooks)); a sandbox network prompt and an MCP server's form cannot. Show those with "Open session".
- **A frozen command.** A background command can be ended, not frozen, so Resume tells the session what was ended.
- **GitHub releases** could not be made with the access used here, so updates come from signed files on `main`.
