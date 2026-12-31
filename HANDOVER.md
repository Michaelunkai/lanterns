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

## State on branch `pc`, 0.10.11 (installed and seen in the real app)

Seen working in the real panel: steps and minutes for every session (a step file where a session has no task-list tool, `lanterns/steps/<session id>.md` in Claude Code's folder; steps from the prompt's own numbered lines until the session writes its list), the finish chart with percent, larger text, Pause and Resume on a trial session (no request to the model while paused), Archive of a finished session, a permission shown on the card with Allow and Deny, going on by itself on one trial session.

Learned from the real app, where the stand-in was wrong:
- `$.session.info()` has no `configRoot` here. The folder is read from `transcriptPath` (`rootOfConfig`).
- A `Box` takes no `flexBasis`: one such prop and the whole panel is refused and stays empty.
- `$.model.complete` answered 429 `rate_limit` for every model on this computer, so the plan beside the session cannot be counted on.
- All sessions share one store file, rewritten whole at every write. Fourteen sessions writing every second gave `Lock file is already being held`, and a render that threw left the panel empty. Write seldom, and never let `ui.render` throw.
- A new version can replace a copy in the middle of a tool call. Everything after `next(e)` in a hook must be able to fail without losing the result.
- `/reload-plugins` run by the mod answers "isn't available over a remote connection" as a reply of its own in sessions under Remote Control. It is not run any more; Claude Code reloads changed code by itself.

Off until tried further: going on and reviving (`goon` in the store is on only when set to true; a file `lanterns/goon/<session id>` turns it on for that session alone, and such a session never revives another). Four tests in `bench/going.sim.ts` fail and `bench/update.sim.ts` does not run on Windows. Two tests of the old "holds under a minute" rule are skipped: work past its time now gets a longer time once.

Trial presses: a file `lanterns/try/<name>.json` with `{"do":"pause|resume|archive|handoff|model|effort|demand","title":"Lanterns test: ..."}` is taken by one open session, only for sessions whose title starts with "Lanterns test", and answered in `<name>.out`.

`release/here.sh` puts the source into the installed copy, unsigned.

## State at 0.11.2 (installed, branch `pc`)

In since 0.10.11: the helpers' patches (estimates from real history, handoff that names the session and asks for a complete handoff, model and effort as one-press buttons with exact names, the queue in a file of its own with its order and arrows, live limits, the chart's percent and letters); a floor under every open step and a total below its steps rebuilt; a permission card that waits two minutes on the panel and then gives the question back to the app; store reads and writes that retry; relayed drawings as files; cards in one fixed order; one card per session; the panel reopened after a reload; archive-all in parallel with pinned idle sessions unpinned.

Open, in the owner's order:
1. Each card: its steps beside its real-time output, both large and beautiful; proportions with many sessions; a compact line per session. Unfinished layout work of the helper: `lanterns-team/ready/4-cards.patch` (one conflict) and `ready/wip/4-uncommitted.patch`.
2. The shared store is still the bottleneck (lock held about 90% with 15 sessions). Wanted: each session's record in its own file, `ui.render` from memory. Started work: `ready/wip/5-uncommitted.patch`.
3. Proofs in the real panel, on sessions titled "Lanterns test…" only: Pause/Resume/Archive timed, Pause all and Resume all side by side, archive-all under 2 s, a question card with its options, an added demand through a trial press (one was lost), handoff/alloff/handall, the queue switched on.
4. Scroll: the panel jumped back up while scrolled; the fixed card order is the first fix, not yet seen to cure it.
5. Tests: `going.sim.ts` 4 fail, `update.sim.ts` does not run on Windows, 3 in `pause.sim.ts` fail since the slow cadence and the permission rule changed, 4 are skipped with a note.
6. Publishing: signed release from `main`, then the one-line install.

The owner's full step list stands in `lanterns/steps/<main session id>.md` under Claude Code's folder.
