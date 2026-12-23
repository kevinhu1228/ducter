# The link between computers (D1100)

A task's agent runs on one computer; the home that records it may be another. This note says how the two
stay one task through a cut, a restart or an update. The older mechanics (pairing, ways, liveness) are in
`system.md` "Workers". Evidence: `research/320`.

## Who it is for

- **The heavy developer** with a server and a laptop doing tasks. Before: each release, a train tunnel
  or a changed Wi-Fi could end a running turn or lose lines of it. After: the task says it is
  reconnecting, then carries on, in the same session, with nothing missing.
- **The consumer** with one Mac: updating Ducter doesn't interrupt what it is doing (phase 2).
- **The fresh user** never sees any of it. There is no setting and no word to learn.

## The rule

**A cut is an ordinary event.** It ends nothing, loses nothing and repeats nothing. Only three things
end a session: its agent ended, the person or the task ended it, or its computer stopped.

## Four parts

### 1. A session's output is a numbered journal

Every frame a session says gets the next number for that session (1, 2, 3 …) and is written to
`<dataDir>/link.db` (SQLite, 0600) on the computer the session runs on, before it is sent.

- The home asks for a session **from** a number; the computer sends everything after it, then goes on live.
- The home writes an event to the Log and moves the session's number on **in one transaction**, then
  acknowledges it. A crash between the two can't happen, so an event is in the Log exactly once.
- An acknowledged frame is deleted. Nothing is ever skipped: if a home stays away until the journal is
  over its limit (256 MB for a session), the session is closed and says so.

### 2. A request with an effect has one id for life

- Every request carries an id no other request ever has. A request whose answer was lost is asked again
  with the **same** id: still running, it is waited for; done, its kept answer comes back; never
  arrived, it runs now.
- A request with an effect is written down before it runs. If its computer restarted in the middle,
  the answer is "interrupted, the result is unknown", never a second run.
- Requests that only read are on a list. They fail at once when the link goes and may be asked again.
  Anything not on that list counts as having an effect.
- The same ledger serves the other direction: an agent's call to one of Ducter's tools.

### 3. An agent reaches Ducter's tools through its own computer

The agent talks to a small address on its own computer (`127.0.0.1`), which passes calls to the home.
While the home is away it waits up to 45 s, then answers the call with a plain "Ducter can't be reached
right now; nothing was recorded". The agent's connection never breaks, so it never gives the tools up
(D1040). The computer's device key stays out of the agent's configuration.

### 4. The home attaches; it doesn't resume

The home keeps, beside the Log, which session each task has: its computer, its key, the number it got
to, and the little the runner must remember of the turn (who opened it, whether it reported). After a
restart it attaches to the session and carries on from that number. Resuming by the agent's own session
id, with a new turn, is the way back only when the session is really gone.

A home that has just started waits five minutes before it closes a session it doesn't know.

## How long a session waits for its home

- In the middle of a turn, or with background work: until it is done.
- Idle: 30 minutes to an hour, then it closes. The home resumes it by id when the task has something new.
- The task's card reads as before: reconnecting, then after the short grace waiting on that computer.

## Phases

1. **The link (parts 1 to 4), built** for sessions on another computer. A home restart and a cut of any length
   no longer touch them.
2. **The holder.** Sessions, their journal and the tools' address move to a process of their own, on
   every computer, the home included. It is started by a version of Ducter and stays with that version:
   a new Ducter starts its own holder for new sessions, and the old one leaves when its last session
   ends. On Linux it runs outside the service's control group; on a Mac outside the LaunchAgent's.
3. **Fewer operations.** The 35 operations a home may ask of a computer become a few general ones
   (files, commands, sessions) under what is left.

## Old and new together

`hello` and `welcome` carry `link: 2`. When either side doesn't, both do exactly what they did before.

## What is tested

With real processes and a proxy that cuts and stalls (`packages/cli/test/link-faults.test.ts`), or the
real socket: the home restarts in the middle of a turn; the link is
cut for 10 minutes; the socket is half open and frames are written into it; a request's answer is lost; a
computer restarts in the middle of an operation; a tool call while the home is away. In the cuts, the Log must
hold every event once, in order, and the agent must have been started once.
