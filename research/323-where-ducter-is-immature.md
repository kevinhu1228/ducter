# 323. Where Ducter itself is immature

2026-12-25, for D1148 to D1151. The author: 「需要非常多的工作仔细反思我们的设计和实现」. What one home's Log and the code
say about where work is lost or misreported. Studies of other products are kept apart, in private research.

## What the Log says (VERIFIED, one home, counts only)

- **A check mark was not earned.** In one week 32 done reports named a test or CI result; 2 matched a command Ducter had seen.
  All 32 were drawn with ✓. A task on another computer was never looked at: the check ran only at home.
- **Words to a task are lost on ordinary states.** 618 deliveries failed in 25 days. One task had 177 refused in a row: its
  session was gone and nothing noticed.
- **Slow opens were a load problem, not a size one.** The 30 s limit was passed only on 2026-12-02 and 12-03. A made-up 70 MB session
  resumed in 2.3 s and a new one opened in 2.2 s (one run each, a busy Mac; INFERRED that load is what is left).

## What the code says (VERIFIED)

- A new working copy held only what git tracks, so a task began by finding out that there was no `.env` and no packages.
- Nothing asked the computer to stay awake: a Mac on its desk fell asleep under a running turn.
- Another model or effort closed the session and opened it again, though OAR 0.159 can change both in place. Checked live once each:
  Claude Code (Haiku to Sonnet) and Codex, under 10 ms, the same session, a word from before still known.
- Remote work goes through its own copy of many paths, and each lagged the local one: evidence, model change, tidying.
- A refusal is a sentence written where it happens; clients can neither translate it nor offer a way on.

## Implications for Ducter, in order

1. A mark means Ducter looked (D1150). 2. Notice a gone session and open it again by itself. 3. One durable inbox per task, written before it
is sent. 4. One interface for a place, home or worker, with one set of tests run on both. 5. A refusal is a code, its facts and its
ways on. 6. Merge and draft PR work from ordinary states. 7. An update of the Mac app keeps running work (D1110's holder, to be proved with one
signed update). 8. A second stall pauses the task and asks once. 9. A line of a change can be pointed at. 10. A task can be opened in the
person's own terminal.

**Summary:** Ducter's rules were sound where they ran and missing on the second path: the remote one, the restarted one, the refused one.
