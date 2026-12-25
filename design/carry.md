# Carry: a task moves with everything it knows (D1146)

Built 2026-12-25. Evidence: `research/322`. Moving's rules and words stay in `where.md` §7; switching's
in `focus-window.md`.

## Who, and what they feel

- **The developer with a Mac and a server** closes the laptop, or runs out of one agent's limit, in the
  middle of something. Before: a refusal to commit first, then an agent that asks what it was told an
  hour ago. After: it goes on with the next step.
- **Someone who has never heard of a session** taps **Continue on …** and nothing about it needs explaining.

## The ladder

Each step falls to the next; the task never stops because one didn't work.

| | When | What goes |
|---|---|---|
| 1 | the same agent, another computer | **its own session**, resumed by its id: every word, step and result |
| 2 | another agent; or 1 couldn't (the computer is gone, the session too large or refused) | **the record**: the task's Log written as the new agent's own session and resumed. Claude Code and Codex |
| 3 | an agent whose session Ducter can't write, or one that wouldn't open 2 | the record as text in the first message, shorter |

Coming back to an agent that has its own session here resumes it, with the record of every step since.

**What stays the same in 1.** Only the records' folder field changes. The words are never edited, paths
included: the first message says what the old folder became. Private reasoning goes when it can't be
opened there (Claude's always, Codex's under another account).

**The record's size.** About 60K tokens as a session, 14K as text; tasks compact at 160K, so there is room to
work. Newest first: whole to 60% of it, then with long inputs and outputs cut, then words only. What the
person said is paid for first, from the whole task. What is left out is counted, and the way back to it
(`log_read` on the task's own stream, from which seq) is in the first message.

**Whose words.** Messages from Ducter say so in the record. Only the person's carry their permission.

## The work

- **A repository.** The branch is pushed, as before. What isn't committed, new files included, crosses as
  a snapshot on no branch (a scratch index; the task's own is untouched) in a git bundle, and arrives as the
  same uncommitted changes. Files git ignores stay. It goes through the person's own home and never to origin.
  - The snapshot stays under `refs/ducter/carried/<task>` on the computer it left.
  - Ducter's own copy there is then clean, so the task can come back to it.
  - Something uncommitted in the copy it arrives in is kept under a ref first. A branch with commits of its
    own there is never reset.
- **A task's own folder.** Its files cross, without what an install or a build makes again. A clone in it is named
  (address, branch, how much isn't committed) and stays.
- **32 MB** at most, packed. Past that, the task is told what stayed and where.

## The order, so nothing is lost

The place there is proven first (D807). Then the old session closes, the work and the session cross, and
the Log says what arrived (`raw.arrived`), with the first message. A restart before the next turn reads it back.

An older worker doesn't know the `carry` op: uncommitted changes stop the move there, as they did.

## Not yet

- Session files of the other agents (pi, Antigravity, OpenCode…): step 3 today.
- A tool's output past 2,048 characters is not in the Log, so not in the record.
- Finished work compared on real tasks, old seed against record: only recall was measured.
- A Claude Code move between two real computers: checked between folders on one Mac.
