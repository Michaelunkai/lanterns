# Answers from the panel (30): handed over half done, 31 Dec 18:03. Applies to main at 0.9.1 (git apply).
Types are clean. In bench/pause.sim.ts, section "answers from the panel", 7 of 9 tests pass. Open:
- "a permission: ..." : pressing the key that starts with "yes-" after an hour of waiting finds a node without onPress. Look at which node carries that key.
- "two asks at once ..." : with two asks in one session and one in another, the first press gives no decision.
How it works: `classic.PermissionRequest` runs beside the app's own question, whichever answers first counts (docs, hooks page). askHere() stores the need under `n:<id>`, every panel draws it, a press writes `r:<id>`, askHere() returns it as `{ decision }`. The wait sits in one-second calls of PING.EXE because only time inside a mods API call is left out of a hook's 40 seconds. go() takes the need down once the call goes on. A question that ends a reply is answered with a prompt of yours. needs.ts is pure.
Rules: only his own press or typed text answers; never by default, by a timer or for several at once; the whole command stands on the card before Allow; a press within 0.6 s of an ask first being drawn is ignored (tests wait with look()).
Not answerable from a mod: sandbox network prompts and forms of MCP servers. They show with "Open session".
