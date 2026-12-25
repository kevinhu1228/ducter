# 322. Carrying a task to another computer or another agent

2026-12-25, for D1146. The author: 「这里换电脑 harness 设计太矬了」. How others carry a coding agent's
work across, what the native session files allow, and what Ducter lost.

## What Ducter lost (VERIFIED, one home's Log since 2026-11-16, counts only)

- 42 switches; 26 went to another computer and 23 of those kept the same agent. All 26 dropped the
  agent's own session and started again from the brief, the checkpoints, the last report and the last words.
- 8 had no checkpoint at all; 12 had 20 or more steps since the last one (up to 161). One seed held 47K
  characters of checkpoints, oldest first.
- Uncommitted changes to tracked files refused the move. New files stayed behind and nothing said so.
- The Log already held the way out: every word and step of the task, whichever agent did it, with tool
  output cut at 2,048 characters. Median 27K characters a task, p90 503K.

## What others do (VERIFIED in source unless said)

| Project | Another agent gets | Another computer gets |
|---|---|---|
| Codex's importer (`external-agent-migration`) | text; steps flattened to notes (2,000 in, 4,000 out); the last summary as a compaction point | nothing |
| casr | native session files, tool names kept, budgeted, read back | nothing |
| berth | what the model could still see, as native items; reports the loss it can't explain | not seen |
| agent-resume | native items; checked with the real app-server without a model call | nothing |
| agent-handoff, cli-continues | a memo and, in the first, the full record beside it with line references | nothing |
| goose | one memo; the last 5 exchanges; the smaller of 30% of the window and 64K | nothing |
| Claude Code teleport (DOCUMENTED) | nothing | the conversation, only from a clean, pushed branch |
| Cline cloud hand-off | nothing | a snapshot commit from a temporary index |

Measurements by others (VERIFIED as published, not repeated here):
- "Handoff Debt" (arXiv 2606.02875): a raw trace cut the next agent's steps by 57–59% against files
  only, notes by 20–46%; the trace raised the solve rate by 6–15 points.
- "You Need the Record" (2611.39334, by a vendor of a recall product): 22–35% of details recalled from a
  summary alone, 77–94% with the transcript to search. Agents did not search unless told to.
- "The Handoff Tax" (2608.24358): from a weaker to a stronger model, less transcript was better.
- Summaries can invent permission (2611.06545): so who said what must survive.

## Our own checks (VERIFIED, scratch folders)

| Check | Result |
|---|---|
| Codex 0.180.0 session made on a Mac, file copied to a Linux server, resumed by id | works; sealed reasoning accepted, same account |
| Claude Code (Opus 5.6) session with private reasoning, moved to another folder, reasoning taken out | resumes; remembers its answers |
| Codex session with sealed reasoning, moved to another folder, through OAR's app-server | resumes; no database row needed |
| A session written by Ducter from the Log's record, with other agents' tool names | opens in both; the agent uses its own tools afterwards |
| 8 facts only the past knows (a port in a file read 60 steps ago, a host never to touch, a dropped attempt) | the old seed 2 of 8 on both; the record 8 of 8 on Claude Haiku, 7 of 8 on gpt-6-luna |

The last is recall on one made-up task, one run each. It is not a measure of finished work.

Traps found by others or here:
- Claude Code finds nothing when two project folders hold one session id.
- A Codex `function_call` whose arguments are an object, not a string, is dropped without a word.
- Claude ties private reasoning to the exact system prompt before it, and Codex seals it per account.
- Rewriting paths inside a conversation breaks that tie; a first message that maps old to new doesn't.
- A model disowns steps it didn't take unless told whose they are.

## Implications for Ducter

1. The same agent on another computer resumes its own session file. Nothing is condensed.
2. Another agent opens the record as its own session, bounded, the newest whole, the person's words kept.
3. The full record stays in reach (`log_read`), and the first message says to look there.
4. Work not committed crosses by itself, through the home, never through origin.
5. Every step falls back to the next; none refuses what the one below can do.

**Summary.** Nobody we read carries both the conversation and the unfinished work, across computers and
across agents. The files allow it, and Ducter's Log makes it possible even when the old computer is gone.
