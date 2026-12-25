# 交给 Ducter / Hand it to Ducter

> D809 (2026-12-03): built on the branch, checked with tests on synthetic sessions and fake
> processes; not yet against a real Claude Code or on the author's MacBook. The decision, with
> what was measured and what is inferred, is in `decisions.md`.

A conversation the person runs by hand in their own Claude Code (a terminal on the home, or on a
computer for tasks) moves into Ducter as a task, carried on in the same folder on the same
computer, from where it stands, without retyping anything.

## Who, what they feel, how it starts

- **The heavy developer** with one long lead conversation in a terminal on a laptop that is a
  computer for tasks (the home is a server): 1.33 GB after several compactions, background agents
  and shells, a standing goal. Before: "tell Ducter to continue session X", which refused while
  it was open, then a GB resume that might not open. After: the conversation hands itself over,
  the person types `/exit`, one line says it goes on in Ducter (顺滑, 放心).
- **The consumer** whose one long Claude Code chat on a lent laptop should become a task: they ask
  it "交给 Ducter", it does the rest.
- **The fresh user** never meets it.

How it starts: the person asks their Claude Code to hand itself to Ducter (it runs
`ducter take`), or asks the partner to carry on a conversation that is still open, and gets one
card.

## Two ways in, one waiting state

**Pushed from inside (`ducter take`).** The conversation runs it on itself through its own shell.
It reads which conversation and which process from where it runs (Claude Code exports
`CLAUDE_CODE_SESSION_ID` and `CLAUDE_PID` to its shell; else the parent processes up to the one
Claude Code's `sessions/<pid>.json` names; `--session <id>` by hand), takes the folder from the
conversation's own record, and keeps one small file on that computer
(`<dataDir>/handovers/<agent>-<id>.json`, 0600). Only when a Ducter there takes tasks: else it
says so and keeps nothing.

- `--note <file>`: the conversation's own hand-over, in a checkpoint's shape: what it is doing,
  what background work it stopped or left running, what is next. Cut to 12K characters, keys hidden.
- `--ongoing "<words>"`: its standing goal and rhythm, when it keeps going on its own.
- `--cancel`: stop waiting. A second `take` updates the note and the wait.

The person's ask in that terminal is the consent for that one conversation: a computer for tasks
reads it for this hand-over without its `records.json` yes, and nothing else.

**Pulled from Ducter.** A conversation the person asks the partner to carry on, or taps in Past
tasks, that is still open where it runs is never a dead end:

| Where | What it shows | Go |
|---|---|---|
| The conversation | one card: **它还在 {computer} 的 {agent} 里开着。 / It's still open in {agent} on {computer}.** | **等你在那边退出就接上 / Pick it up when you close it there** (no default) |
| Past tasks' card | **还在 {agent} 里开着 / Still open in {agent}** | the same words as its button; then **等你退出就接上 / Picked up when you close it** |

The partner never tells the person to `/exit` (the card does). Go writes the same file where the
conversation runs (the home itself, or the worker's `handover_wait`), the person's words going
with its first turn. With Bridge on, someone who only wants to ask or tell it something is still
sent to Bridge (D409).

## Waiting, closing, carrying on

| State | Seen where | Words |
|---|---|---|
| waiting | Tasks, as a task-less wait with its deadline | **等你在 {computer} 上退出 {agent}，就接着做 {folder} 里那段对话 / Pick up your {agent} conversation in {folder} when you close it on {computer}** |
| taken | the conversation: one line, the task's chip under it | **接着做你 {computer} 上 {folder} 里那个 {agent} 对话了。 / Carrying on your {agent} conversation in {folder} on {computer}.** |
| expired (24 h) | Tasks, in today's finished part, with **再等等 / Wait again** | **没等到：它在那边一直开着 / Didn't happen: it stayed open there** |
| failed | the conversation, once | **没能接着做你 {computer} 上 {folder} 里那个 {agent} 对话：{why}** |

- **Only the computer it runs on can see it close**, so the watch runs there: core on the home,
  the worker on a computer for tasks, every 5 s; a worker sends what it sees up (`handovers`).
  Closed: its process ended, or that process has another conversation open (`/clear`, `/resume`).
- **Carried on by D377's path**: a folder task in its own folder on that computer, the same agent.
  The note is the task's brief and its **first checkpoint**, so any new session of it (a resume
  refused or too slow, D804; a compaction; a move) starts from it. The file there is removed.
- **Never twice**: one file per conversation there, one `handover` record per conversation at the
  home, a carry-on in flight never started again, a conversation already a task opens that task.

## A transcript too big to resume

From 200 MB (INFERRED threshold; `decisions.md` says why) a conversation is not resumed: a new
session of the same agent carries it on from the conversation's own newest compaction summary
(Claude Code writes it as a `user` record with `isCompactSummary: true` after each
`compact_boundary`), the hand-over and its last turns. The summary is read backwards from the
file's end, 4 MB at a time, at most 256 MB. Its steps say once **这段对话太长，没有整段接回来：新会话从它
自己的摘要和交接说明接着做 / This conversation is too long to pick up whole: a new session carries on
from its own summary and hand-over**. The earlier turns stay readable in the task. The summary is
read for every Claude Code conversation carried on, so a fallback never starts from nothing.

## Where it lands

A carried-on conversation is a task. When it said it keeps going on its own (`--ongoing`, the
conversation's own judgment, never a phrase match), its first turn says Ducter's clock keeps the
rhythm now (`wait_for`; its own loops, wake-ups and background shells ended with it) and its first
wait of its own makes it a task in rounds (D427), shown in 看守中 / Looking after (D511). One with
nothing that wakes it stays a task: nothing comes back by itself.

## The hand-over note's shape

What `ducter take --note` reads; written by the conversation itself:

```
Doing: <the work and where it stands, with file and branch names>
Stopped / left running: <background agents, shells, watchers; what each was for>
Next: <the next steps, in order>
Waiting on: <people, CI, reviews>, if any
```

## The other way: 在你的终端里接着做 / Continue in your terminal (D1161)

**Who:** the heavy developer who wants the keyboard for ten minutes: their own terminal, their own
keys, this very conversation. Before: they look for a session id and fear breaking the task. After:
one line, and one button back. A consumer meets it only as a line in a ⋯ menu. Nothing to set up.

One conversation has one writer. The home keeps who holds it (`<data>/in-terminal.json`), shown on
the card as `terminal`:

1. **Asked**, where the words go: what happens, and that a working task stops first.
2. **closing:** Ducter stops a turn under way and closes its own session. No line is shown yet: it
   would open a second writer. When it waits on something it says what: background work of the task, a
   computer that is away, or a program there that already has the conversation open.
3. **yours:** the line, `cd <folder> && claude --resume <id>` or `codex resume <id>`, with the account
   folder the task uses. Copy it, or in the Mac app on that Mac, Open Terminal, only by the person's
   tap (a `.command` file that deletes itself, run in Terminal). Elsewhere the computer is named; no ssh,
   since Ducter keeps no route to it.
4. **returning:** after Take it back, until that program has closed, looked at every 5 seconds. Exact
   for Claude Code (its record of what is open) and for Codex (the lock it holds on a session it writes,
   `thread-writer-locks/<id>.lock`). A Codex without that lock, or on Windows, or a Claude Code that
   keeps no such record: its file quiet for two minutes counts. **已经退出了 / It's closed** is always
   there and is believed over a program's stale number, a look that failed and a computer that is gone
   for good; what couldn't be read is said in the transcript. The exception is a program proven to have
   it open right now: Codex's lock, or the process in Claude Code's record when that process really is
   Claude Code (a number is given to another program later, so the process itself is looked at). Then it
   says to close it there first. Where the process can't be looked at, the person's word stands.
5. **Back:** the turns written there join the transcript under **你在终端里接着做的 / You went on in your
   terminal**, words held meanwhile are said in order, and the next turn resumes the same session. The
   last 200 turns come, from the last 8 MB of its file, and it is said how many earlier ones are left
   out, or that some are. A slash command typed there is
   a turn of the person's. They are on the record before the home forgets who had it, and a home that
   stopped in between doesn't say them twice.

**先不用 / Not now** ends it at any moment before it is theirs.

**Which session, whose account and which folder is the runner's to say** (`Runner.sessionOf`), or that
nothing has begun: whoever runs the task is the only one who knows, after a switch of account or a move.
The home never works it out from the Log or from the transcript's own summary; when the record was last
written is the file's own time.

**The same session coming in by the other door.** Handing a lent task's session over (`ducter take`, or
picking it up from past conversations) is Take it back, answered with that task. Whether it closed there is
looked at, never taken from the hand-over. Its note and what the person asked are what the task hears next. A session of any other
task Ducter has is refused by that task's name: one conversation never becomes two tasks.

**The runner keeps it, at the one place a session is opened.** It asks the home whether the task is
lent each time and remembers nothing itself:

- **Two places say no, and no others.** Being lent is the first reason in `notYet`, the one function that says
  why a task's words don't go yet (D1155); a turn or a resume of Ducter's own asks the same (`setAside`). And
  `startSession` looks once more right before the agent's process starts, for a start already under way. So
  a resume after a death, background work that ended, a home that restarts and a computer that comes back all
  stop there. `goOn` calls `drain` when it is back.
- **No session opens beside one still closing** (about ten seconds for a real agent). `startSession`
  waits for every close of this task under way, a lend's or an ordinary park's, before it opens the
  next, and the wait spends none of the tries at a session Codex still holds. After a minute the start lets
  go: the words, or the work it was in, go on once it has closed, never in a new session and never as a
  failure. Where nobody can say a session on this computer ended, the start fails with Try again, which asks.
- **Ducter doesn't move while one is lent** (`move.md`), and lends nothing while it is held still for a move.
- **Words wait where all words wait**, the task's one list of owed words (D1155), and are said in order
  when it is back (`goOn`).
- **`letGo(taskId)`** closes the session once nothing of the task runs, a commit, a merge or a push of its
  work included, and no commit begins until that close is over. It answers ok only when the
  close is confirmed; else why not: `turn`, `background` or `away`. On another computer that is the
  worker's own answer that the process ended, not that it was asked to.
- **Refused meanwhile:** merge, a pull request and undoing its changes (`in_terminal`, one of D1159's
  refusals), another AI, account or computer; and a commit by another task on the same working copy
  (`copy_in_terminal`), since the person may be writing there. A PR's merge that already waits on GitHub goes on: it touches
  neither the session nor the folder. A merge that ended as it was lent archives the task once it is back. The
  working copy isn't tidied away. Everywhere the task is shown as waiting, never as done.
- **A worker too old** to look at a session refuses at the ask, and says to update it. A home too old
  for it is said by the app before anything is sent (`welcome.can`).
- **Codex refuses a second writer by itself.** Met as the task goes on (that program is still closing),
  Ducter tries the same session a few more times and never starts a new one beside it.

Cancelling the task hides who has it, and it stays theirs. What this can't stop: the same line run
again after it was taken back. `/clear` typed there starts another session, which is not picked up.

## Not here yet (todo)

A real Claude Code resume of a large file (the 200 MB line is reasoned, not measured); Codex's and
pi's own sessions and summaries for `take`; a skill or a slash command in Claude Code that runs
`take` with its note.
