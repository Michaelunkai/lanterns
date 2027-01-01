# Lanterns

A side panel for the Code tab of the Claude desktop app on Windows. Every session you run, in any folder, is a small lantern spirit with a ring of progress. You see what it is doing, whether it needs you, and how long is left: for the step it is on, for each step to come, for the whole list, and until all your sessions are done.

It adds one short request to each session, about 90 tokens, for a finely cut step list, and it has a small model plan the steps of each demand you add. [Detailed steps](#detailed-steps) says how to turn both off. Otherwise only what you press can use tokens: Resume, a demand you add, a change of model or effort, or one of your own commands.

Only sessions that run, wait for your answer or are paused are shown. A finished, archived or deleted one leaves within a few seconds.

![Lanterns with five sample sessions](docs/lanterns.png)

## Install or update

You need Claude Code 2.1.335 or newer (type `/status` in the Code tab to see it). Open PowerShell in any folder and paste this line:

```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; iex (irm https://raw.githubusercontent.com/Michaelunkai/lanterns/main/install.ps1.txt)
```

It runs [`install.ps1.txt`](install.ps1.txt), which downloads the panel into that folder, checks every file, replaces an older copy, and removes what it downloaded. What the panel learned about your pace stays.

0.12.46 came without a signature, so a copy you already have takes it by running the line once more.

**From 0.7.0 on, new versions install themselves.** Once a minute one of your sessions looks at this repository, and at nothing else. It takes a release only if that is newer, signed with the release key and complete, and swaps it in while your sessions go on. One that does not load is taken back. This uses no tokens. Turn it off at the bottom of the panel or with `/lanterns update off`.

**No restart is needed.** Claude Code reloads a mod in `~/.claude/skills` when its code changes. In each running session the new version takes over from the one before and goes on where that one was: replies, pauses, countdowns and demands under way carry on. A session at rest may switch only with its next message. The bottom of the panel shows the version and in how many running sessions it is. If a session does not switch, type `/reload-plugins` in it. If a new version fails to load, the one before goes on and the panel says so.

The very first install is the exception: start a new session in the Code tab, and the panel opens by itself, in every session from then on. Try `/lanterns demo` to see it with five sample sessions.

## Uninstall

```powershell
Remove-Item "$HOME\.claude\skills\lanterns" -Recurse
```

## If a new version does not show

A session at rest takes a new version by itself within about half a minute. Claude Code loads changed code of a mod only once a reply has ended, so a session in a long reply takes it right after that. Until then its panel is drawn by a session that already runs the newest version, so you see and use the newest panel there too: the drawing and your presses pass through this computer's own store, as plain data. The bottom of the panel names the version it runs, how many running sessions have it, and the reason if a newer one is not there: no answer from GitHub, a release that did not load, or a copy outside the skills folder. **Try again** looks once more at once.

## Buttons

Every card has **Archive**, **handoff** and **Pause** (or **Resume**), in every state.

- **Pause** on a session ends the reply under way, its helpers and its background commands within about a second, and lets no request reach the model until you press **Resume**. The panel says "Paused" only once everything has really stopped. A message, a schedule or a finished job that turns up meanwhile waits, unread.
- **Resume** sends the session one message: carry on, at which step, what the pause ended. After a restart it reopens the closed session first. A session that a crash or reboot cut off gets Resume too.
- **Pause all / Resume all** is one button that changes with the state.
- **handoff**, **handall** and **alloff** run your own slash commands of those names, from your `.claude` folder or a plugin; your own copy comes first. `handoff` runs in that one session. `handall` and `alloff` are for commands that look after every session themselves, so each runs once, in the session you click in, and needs a second press. All three end the present reply of the session they run in. With Remote Control on, the app lets no reply that a press began start a session, so a `handall` pressed in a session at rest is done by the panel itself: it makes the same calls your command makes, starts no reply and uses no tokens, and says what it started. The app may ask you to allow each start, as it does for a typed `/handall`.
- **Archive** on a card archives that session with one press, in any state. What still runs in it is ended first, as Pause does it. **Undo** brings it back.
- **Archive all not running** at the top archives every open session of the app in which nothing runs, also the ones the panel does not show. It asks the app about each one right before it goes. A session stays when it has a reply under way, helpers, a background command, a wake-up it has set, or a demand on its way; when it is paused, cut off or waits for your answer; and when the app gives no clear word on it. The panel then says how many went and why others stayed. Nothing is ever deleted.
- A session that hands off, whether by the button, by typing `/handoff`, or because `/alloff` reached it, shows "Handed off" and no longer counts toward the finish time.

## Queue

At the top of the panel. **Off until you press Turn on**; until then it holds nothing.

- **How many** sessions run at once: 1 at first, changed with **−** and **+**. All sessions take part, new ones too: one without a place is held before its first request and uses no tokens.
- **When one is finished, the next starts by itself**, within about three seconds. Finished means: every step done, no reply, helper or message under way. While the queue is on, the running session goes on until its steps are done, as described below.
- **Order**: always shown, also while the queue is off; then it is the order it would run in. One press on **↑** or **↓** moves a session by one, whenever you like. Put above the running one, a waiting session takes its place; the other stops and comes after it. **Next** on a waiting card puts that one in front. Your order is kept when you turn the queue off. Each row says when it is expected to start; after a session of unknown length no time is given.
- **Turned on over sessions at work**, those first in the order go on and the others stop, to carry on in turn.
- **No standstill.** One that waits for you gives its place away after two minutes, one that waits for a command of its own after fifteen, and is served first when it can go on. A session that crashed or was closed is opened again at its turn. One the app cannot open is set aside with the reason and tried again later. A usage limit keeps the place, so the others do not run into it as well.
- **You stay in charge.** Pause gives the place to the next one, Resume lines the session up again, and Pause all stops the whole queue. A command you press yourself, such as handoff, runs at once, also in a waiting session; it takes a place meanwhile.
- **Turn off** and everything the queue held goes on. A held session whose process has closed keeps its **Resume** button.

## Sessions go on until every step is done

A reply that ends with steps left is followed by the next one, by itself, within about two seconds. That goes on until every step in the session's list is ticked. The switch for it is at the bottom of the panel, and it is on.

- **You end it** with Stop or Escape, Pause, handoff, alloff or Archive. Claude Code itself refuses anything a mod sends after your Stop, until you write again.
- **It never answers for you.** An open question, a permission, a plan, or words that wait for you stay as they are. The message it sends goes out under the panel's name, not yours, and says that it answers nothing and approves nothing.
- **It does not push past a no.** After an action that was turned down, a refusal, or an error only you can mend, the card says why and waits.
- **A used-up limit** is waited out to the minute it resets, also through a restart of the app. A server error is tried again after 30 seconds, then 1, 2, 5, 10 and 15 minutes.
- **A background job is left alone.** It brings its session back when it ends. If its process is gone and nothing said so for a minute, the session is told.
- **Three replies in a row that finish no step** end it (one that did real work counts half). The card then shows the session's last words and one button, **Go on**.
- **Ticks have to be earned.** Steps ticked in a reply that did nothing else are looked at once more.

Each go sends one message, about 130 tokens the first time in a conversation and 45 after that, and has the chat read again from the cache. The bottom of the panel shows what the server really counted.

**A session that broke off is taken up where it was.** One whose process closed in the middle is opened again by another open session: three times at most, after 0, 2 and 10 minutes. It is told what step it was on and to check what was already changed. A request without a byte for fifteen minutes, longer than Claude Code gives one, is given up and sent again. A command is never ended for being quiet. Where bringing it back fails, the card says why and has one button, **Restart**. This needs at least one open session: with the app closed nothing runs.

## Add a demand

Type into the field on any card and press Enter. The demand is added on top of what the session is doing: nothing is stopped or replaced.

1. **Saved first.** Your words are on the disk before anything else happens, and stay there until the session has them. If they cannot be saved, the card says so and keeps the text.
2. **In the list at once.** The demand stands among the steps from the moment you press Enter, marked with a plus, and its minutes are in the total and the finish time. The card says how much was added.
3. **Planned on the side.** One short call to a small model, outside the session, cuts it into steps, usually within seconds. The session does not notice, even in the middle of a long command. The time is corrected once when the plan is there. Without a plan the demand stays one step, and the session cuts it itself.
4. **Handed over at a safe point.** A session at work takes it in after its present action, with the plan. One that waits for your answer gets it after you have answered, so it never counts as the answer. A paused one gets it when you resume. Your words go in unchanged.
5. **Confirmed.** Each message carries a mark of its own. The card says "picked up" only once that mark has been read back from the session's own conversation, and "in its step list" once its steps stand there. From then on they count as the session's steps, not twice.

A demand that was turned away is tried again by itself. One that shows nowhere is sent again only where it is certain that it did not arrive. Where that cannot be told, the card says so and offers **Send again**. After a crash or a reboot it goes in once the session is open again.

## Model and effort

Each card shows the model that answered the session's last request and the effort in force. Pick another and it is used from the next request, inside the reply under way, which goes on without a break. The two lists at the top do the same for every session shown and say how many are on it. A paused session changes when you resume it, and none is woken for it.

- The panel asks for the change in that session alone, and writes no setting of yours.
- Newer models take an effort level with a message, so a session in the middle of a reply gets a two-word one, "Keep going."
- Each model reads the whole chat again at its first request, which uses more of your limits. On older models a new effort level does too.
- The lists hold the models the app names. If it names none, they hold the ones your sessions have run on and the newest of each family; one the app refuses is not used, and the card says why.

A session in which the panel has not loaded has the same buttons: there the desktop app stops it, and sends it the message that sets it going or asks for the handoff. If the app refuses, the panel says so and does not call the session paused.

What a pause cannot do: freeze a command halfway. A running command is ended, and Resume names it so the session can check and start it again. A scheduled run that falls inside a pause is not made up later. Resuming, `handoff`, `handall` and `alloff` use tokens; pausing does not.

## Detailed steps

Press a card to see every step in full: done with the time it took, running, and still to come with its minutes. Under the running step stand the actions the session has really taken in it. They come from its own tool calls and cost nothing.

A session decides how finely it cuts its own list, and the panel never makes steps up. So it asks each session once, beside a result it reads anyway or your first prompt, to break every demand into small steps that can be checked. That request is 68 words, about 90 tokens. A longer list also costs the session some tokens to write.

The steps of a demand you add are planned by the smallest current model, given only the demand and the open steps. That is estimated at 250 to 850 tokens in and 50 to 200 out for each demand, and the bottom of the panel shows the average that the model really reported. Handing the demand over adds your words and about 150 tokens to the session.

The switch at the bottom of the panel, or `/lanterns detail off`, turns both off.

## Commands

- `/lanterns`: open the panel
- `/lanterns demo`: sample sessions
- `/lanterns check`, or **Copy check** at the bottom: copy which parts have really worked on this computer, when, what failed and why, and what was not tried yet. It has no names, folders or chat text, and it tries nothing out on your sessions
- `/lanterns auto off` / `auto on`: stop or start opening by itself
- `/lanterns detail off` / `detail on`: stop or start asking sessions for detailed steps
- `/lanterns forget`: erase what it learned about your pace

## Working on it

Every update has to take effect in running sessions, with no restart. [CONTRIBUTING.md](CONTRIBUTING.md) says how, and `release/build.sh` refuses one that would not.

## What each card shows

The last five messages the session wrote in its own chat, newest first, in its own words. Press the card to read them whole. Your weekly and 5-hour limits stand at the top, with how much is used and left: the figure the app itself shows, asked of it every 15 seconds while something runs and every minute otherwise, and also right after an answer of any session (at most every 10 seconds), by one session for all, and every figure that comes with an answer of any session. The higher one counts, since use only grows until the limit resets. When the app does not answer, it is asked less often and the panel says how old the figure is. None of this uses tokens.

## Who finishes when

Every session has a line of its own, soonest first. Its figure moves along the line as the work goes on, with its percentage beside it and the time it should be done at the end. The percentage is the same count as the minutes on the card: the work so far, out of that plus what is left, so each step counts by its minutes. It goes back only when work is added, and stays under 100 until the session is done, when its line leaves the panel. A session that waits for you or is paused stands still. The figures do not bob where Windows is set to show no animations.

## How the time left works

Each step's length is predicted from similar steps you finished before, from its place in the list, and from how this session's own steps are going. Quick first steps count for little, because looking around says little about the heavy work after it. The rest of the list is simulated 300 times, and the clock is set to a time that is enough in 6 of 10 of those runs.

**It counts down like a clock.** Ten minutes read nine a minute later, for the session, for the running step and in every panel. New facts can bring the finish forward. Only added work can move it back, and the card then says so, such as "+4 min, 2 steps added". Splitting a step into parts adds nothing. The total is never less than the steps still to do. When the step under way outlasts its time, the coming ones keep theirs: the total stands still, reads "at least 12 min", and the step shows how long it has run. A background job the list waits for is timed too, by what the session says of it or by the same command before. The clock stands still while a session waits for you or is paused.

That rule has a price. A number that may never rise cannot correct itself upward, so in the middle of a job it is further off than one that is guessed anew all the time.

Every running session has a number, from about a second after it starts. With little behind it, it is marked **first guess**. A session with no step list gets one for the whole reply, from how long your replies to similar requests ran. On first start it reads up to 80 of the session files Claude Code keeps on this computer, a little at a time, to learn your pace.

All figures here are from **synthetic** sessions, in `bench/RESULTS.txt`:

- On sessions made to the shape of real use (many small steps, steps ticked late, background jobs of an hour), the clock was typically off by 1.6 times at the start and 2.2 halfway. 24% ran past it, for 2% of the job.
- On that set the version before 0.8.0 showed less than its own steps needed 83,071 times. Now it never does.
- After quick first steps the estimate used to be off by 2.4 times and far too low. It is now off by 1.8.
- In 3,243 looks at drawn cards no number rose without added work. The same test on version 0.3.0 found 63 rises.
- An added demand is typically off by 2.4 times at the key press, when only its words are known, and by 1.7 once its steps are planned, if the plan names the right steps.
- 8,583 demands were added in 2,000 random rounds with 3,808 crashes and restarts. Every one arrived once, word for word. The same test found version 0.4.0 losing 4 of 1,049.

`bun bench/backtest.ts` tests the estimates, `bun bench/clock.ts` the countdown, `bun bench/added.ts` the time of added demands, `bun bench/adds.ts` their delivery through crashes and restarts, and `bun test ./bench/pause.sim.ts` the cards and buttons, with several sessions side by side in a stand-in for the app. Real accuracy on your work is what the panel shows you.

## What it reads and writes

- Reads: this session's own events, the desktop app's session list, once the past session files, and the file of a running session in which the panel has not loaded. Step wordings are stored as numbers, not text, in what it learns.
- Writes: only its own store in `~/.claude/plugins/store` and small files in `~/.claude/lanterns`, one for each session that runs. A session's record there (name, steps, state) goes after 24 hours, or once you resume it.
- Demands you add wait there too, and go a few minutes after the session has them.
- Acts only when you press, pick or type something, apart from the one request for detailed steps and handing over what you added.
- The plan for a demand goes through Claude Code to the model, like any other request of yours. It sends nothing else over the internet.

Not made or endorsed by Anthropic. MIT license; see `LICENSE` and `NOTICES`.
