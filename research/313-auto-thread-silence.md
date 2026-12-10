# 313: Why mem-release's thread went silent after the OK, and how a question was lost (2026-12-10)

Source: hel's Log (read-only, `events` table) and the `ducter` user journal on hel, 2026-12-10
07:43–08:15 UTC. Task `dvi3a8f4` (the mem-release Auto's run for Nowledge Mem 0.10.135), Codex on the
worker Mac "Macbook Pro M3"; Slack #release, thread `1796824006.942249`. Code read at `origin/main`
52a1d97f3. Nothing was sent to Slack and the running task was not touched.

## What happened

| UTC | Log seq | Event | Tag |
|---|---|---|---|
| 07:43:36 | 169459 | The task posts its GA plan in the thread itself (`inbox_reply`, `bridge_msg` out, `by: task`) and waits for an approver's OK | VERIFIED |
| 07:44:15 | 169482 | The task's last line in the thread: Steam.yang's 「好的」 is not an approval | VERIFIED |
| 07:44:28 | 169516 | The approver's `:ok:` on the plan reaches the task (`bridge_msg` in, `state: task`) | VERIFIED |
| 07:45:01–07:45:29 | 169534, 169543 | The task records the approval in the ledger, dispatches the site deploy and reports **progress** 「Siwei 的 GA 批准已生效。网站发布说明已合并，部署已启动。…」 | VERIFIED |
| 07:45–08:14 | 169543…170692 | Six more **progress** reports (deploy, promotion started, desktop and Docker promoted). No `bridge_msg` out for mem-release after 07:44:15 | VERIFIED |
| 07:51:55 | 169834 | The task goes `offline` (the Mac), then `parked` | VERIFIED |
| 07:54:29–07:59:27 | 169907, 169967, 169974, 169995 | Four waits fire; each `runner.send` finds no session and **starts its own** (residency `provisioning`) | VERIFIED (events), INFERRED (one start per send, from the code below) |
| 07:58:28 | 169984/169985 | 「在 GA 流程了么？」 reaches the task as a user turn; its send starts a fifth session | VERIFIED |
| 08:00:37, 08:01:27 | 170004, 170099 | Two starts fail: `Macbook Pro M3 didn't answer start in 300 s`; task `failed`, `cant.resume` | VERIFIED |
| 08:01:40, 08:03:25 | 170113, 170226 | **Two sessions come up side by side** (the second says 「接续会话发现同版晋升已启动，没有重复派发」) | VERIFIED |
| 08:03:29 | 170230 | The question's own start fails last (≈300 s after 07:58:28) | VERIFIED |
| 08:03:35 | journal | `[slack] an envelope: Macbook Pro M3 didn't answer start in 300 s`: the throw reached the Slack handler; nothing held the words | VERIFIED |

## Causes

1. **Progress never reaches the thread (by design so far).** The channel door (`channel-door.ts`)
   relays a run's `needs_input` (D939 B), `blocked` (D939 E), `done` and `failed` reports into its
   thread; `progress` is not relayed. The thread hears the run only when the task itself calls
   `inbox_reply`, and after the OK it didn't (a model choice: its brief tells it to use `inbox_reply`
   for one question and the outcome). D939's own rule says "every question, yes and state the run
   needs is said there"; the build left the yes and the state between plan and done out. VERIFIED (code).
2. **A word in the thread is not held when a session can't start.** `runner.send` holds words that
   couldn't reach a session only when they are a card's answer (`opts.answer`, #363's `owed`). A
   thread follow-up (`channel-bind` → `tellTask` → `runner.send` from "partner") throws instead; the
   throw ends in the Slack envelope handler. The words stay in the steps as an input, so the transcript
   looks delivered. VERIFIED (code, journal).
3. **Every cold send starts its own session.** With no session, each `send` runs `resumeOrSeed` →
   `startSession` → `harness.start` with nothing in flight shared. On a worker that keeps its socket
   but doesn't answer, every one waits the worker op's 300 s, and any that succeed race: two sessions
   ran the same release at once (it was lucky the second checked before dispatching again).
   VERIFIED (code, 170113 and 170226).
4. **Nobody tells the thread that the computer is away.** The runner's `device:unreachable` state and
   `cant.resume` go to the owner's Ducter (card, ladder, partner); the thread's door ignores
   `task_state`. VERIFIED (code).

## What the design already allows (D473, self-repair.md)

A task that ran and can't carry on (`cant.resume`) is handed to the partner at once, which may
`task_switch` it to another agent there or a computer the person allows; **never a move by Ducter
alone (D477)**. A computer that is away is not a failure: the answer waits through D293's grace and
goes when it is back. So code may hold the words and tell the thread; moving the run to another
computer the Auto may use stays the partner's judgment (or a later decision). INFERRED from
design/self-repair.md §"A task that ran and can't carry on".

## Implications for Ducter

- The thread needs a line at each state the people there wait on. The model knows which progress is
  such a step (it read the plan and the Auto's file); code knows when a word came in and when the
  session can't run. Split accordingly: the report says `milestone`, code posts it; code posts the
  first report after a word in; code says the computer is away, once per outage, with the last
  report as the answer.
- Code can't tell an approval from a "好的": whose yes counts is the Auto's people table, read by the
  task (D939 A's code-checked approval is still owed). A fixed 「收到 OK，开始 GA。」 from code would
  claim what only the model checked. The 👀 reaction (the hub's, in flight on another branch) is the
  instant "seen"; the run's next report is the answer.
- A word in an Auto's thread must be held like a card's answer, and one start at a time per task.

## Summary

The approver's OK was taken but only `needs_input`, `blocked`, `done` and `failed` are said in a
run's thread, so six progress reports went only to the owner. The question while the Mac was away was
lost because only a card's answer is held when a session can't start, and five concurrent starts
(two of which came up as parallel sessions) let the question's own start fail last.
