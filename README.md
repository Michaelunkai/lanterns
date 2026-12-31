# Lanterns

A side panel for the Code tab of the Claude desktop app on Windows. Every session you run, in any folder, is a small lantern spirit with a ring of progress. You see what it is doing, whether it needs you, and how long is left: for the step it is on, for each step to come, for the whole list, and until all your sessions are done.

Watching costs nothing: it calls no model and adds nothing to what Claude reads. Only what you press can use tokens: Resume, a message you type into a session, or one of your own commands.

Only sessions that run, wait for your answer or are paused are shown. A finished, archived or deleted one leaves within a few seconds.

![Lanterns with five sample sessions](docs/lanterns.png)

## Install or update

You need Claude Code 2.1.335 or newer (type `/status` in the Code tab to see it). Open PowerShell in any folder and paste this line:

```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; iex (irm https://raw.githubusercontent.com/Michaelunkai/lanterns/main/install.ps1.txt)
```

It runs [`install.ps1.txt`](install.ps1.txt), which downloads the panel into that folder, checks every file, replaces an older copy, and removes what it downloaded. What the panel learned about your pace stays.

Start a new session in the Code tab and the panel opens by itself, in every session from then on. Sessions that were already open pick it up after a restart of the app. Try `/lanterns demo` to see it with five sample sessions.

## Uninstall

```powershell
Remove-Item "$HOME\.claude\skills\lanterns" -Recurse
```

## Buttons

Every card has **handoff** and **Pause** (or **Resume**), in every state.

- **Pause** on a session ends the reply under way, its helpers and its background commands within about a second, and lets no request reach the model until you press **Resume**. The panel says "Paused" only once everything has really stopped. A message, a schedule or a finished job that turns up meanwhile waits, unread.
- **Resume** sends the session one message: carry on, at which step, what the pause ended. After a restart it reopens the closed session first. A session that a crash or reboot cut off gets Resume too.
- **Pause all / Resume all** is one button that changes with the state.
- **handoff**, **handall** and **alloff** run your own slash commands of those names, from your `.claude` folder or a plugin; your own copy comes first. `handoff` runs in that one session. `handall` and `alloff` are for commands that look after every session themselves, so each runs once, in the session you click in, and needs a second press. All three end the present reply of the session they run in.
- A session that hands off, whether by the button, by typing `/handoff`, or because `/alloff` reached it, shows "Handed off" and no longer counts toward the finish time.

A session in which the panel has not loaded has the same buttons: there the desktop app stops it, and sends it the message that sets it going or asks for the handoff. If the app refuses, the panel says so and does not call the session paused.

What a pause cannot do: freeze a command halfway. A running command is ended, and Resume names it so the session can check and start it again. A scheduled run that falls inside a pause is not made up later. Resuming, `handoff`, `handall` and `alloff` use tokens; pausing does not.

## Commands

- `/lanterns`: open the panel
- `/lanterns demo`: sample sessions
- `/lanterns check`: copy a short check of the panel, with states and counts and no names or text
- `/lanterns auto off` / `auto on`: stop or start opening by itself
- `/lanterns forget`: erase what it learned about your pace

## How the time left works

Each step's length is predicted from similar steps you finished before, corrected by how this session's own steps are going and by the time already spent on the current one. The rest of the list is simulated 300 times: the middle outcome is the number you see and 8 in 10 outcomes give the range. Time spent waiting for you does not count. After each finished list it scores its own predictions and corrects the next ones. That score is shown at the bottom of the panel.

Every running session has a number, from about a second after it starts. With little behind it, it is marked **first guess**. A session with no step list gets one for the whole reply, from how long your replies to similar requests ran. On first start it reads up to 80 of the session files Claude Code keeps on this computer, a little at a time, to learn your pace.

Back-test: `bun bench/backtest.ts`. Buttons, cards and first numbers: `bun test ./bench/pause.sim.ts` runs several sessions side by side in a stand-in for the app. The data is **synthetic**; `bench/RESULTS.txt` holds the result. For typical work with a step list, the middle estimate was off by 1.63 times, against 1.93 for "average finished step times steps left", and the range held the real finish 78% of the time. Without a step list it is off by about 2 times, and nothing tells it that a reply is about to end, so close to the end it says too much. Real accuracy on your work is what the panel shows you.

## What it reads and writes

- Reads: this session's own events, the desktop app's session list, once the past session files, and the file of a running session in which the panel has not loaded. Step wordings are stored as numbers, not text, in what it learns.
- Writes: only its own store in `~/.claude/plugins/store`. A session's record there (name, steps, state) goes after 24 hours, or once you resume it.
- Acts only when you press a button.
- Sends nothing over the internet itself.

Not made or endorsed by Anthropic. MIT license; see `LICENSE` and `NOTICES`.
