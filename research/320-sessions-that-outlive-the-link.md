# 320: Sessions that outlive the link (pi's Roam, our own link, 2026-12-23)

**Question.** The author finds Ducter's cross-machine handling "not engineered, efficient or reliable
enough". What does our link lose today, how often is it cut, and what does pi's Roam do that we don't?

**Method.** Read-only. Roam: `earendil-works/pi` at `9e875e6`, cloned and read, nothing run
(`apps/roam/docs`, `packages/env/docs`). Ours: the code at `1a037a898`; hel's journal and Log for the 7
days to 2026-12-23, two workers.

Tags: **VERIFIED** = seen in code or logs; **DOCUMENTED** = the project's own docs, not run;
**INFERRED** = our reading.

## 1. How often our link is cut

| Claim | Tag | Source |
|---|---|---|
| 243 worker links closed in 7 days over two workers: 148 with 1006, 57 "shutting down" (the home restarted), 37 for silence, 1 after a wake. 129 new connections replaced one still open. | VERIFIED | hel's journal |
| The home stopped 29 times. | VERIFIED | hel's journal |
| The usual gap is 13 to 23 s; 9 gaps passed the 135 s after which the home ends the sessions. | VERIFIED | hel's journal |
| After a release the worker updates itself, so its link usually drops a second time within about 2 minutes. | VERIFIED | hel's journal |
| Tasks said "disconnected; the task carries on when it is back" or "delivery failed" on most days. | VERIFIED | hel's Log |

So the link is cut about 17 times a day per worker. A cut is an ordinary event, not a fault.

## 2. What a cut costs today

| Claim | Tag | Source |
|---|---|---|
| Session frames have no number and no acknowledgement. The worker keeps frames only after its socket's close event, so what it wrote to a half-open socket (up to 45 s) is gone and nobody knows. | VERIFIED in code; the loss itself not observed live | `cli/src/uplink.ts` `createHold`, `runner/src/worker-host.ts` `pump` |
| A request in flight when the socket goes is failed as "not connected", though the worker may have finished it; its answer is dropped. The caller can't tell "never ran" from "ran". | VERIFIED in code | `core/src/workers.ts` `failPending`, `createHold.send` |
| A restarted home knows none of the held session keys and closes every one as an orphan, then resumes each by id with a new turn. Every release does this to every task running on a worker. | VERIFIED in code | `core/src/workers.ts` hello, `runner/src/runner.ts` recovery |
| A cut over 2 minutes closes the sessions, in the middle of a turn too. | VERIFIED in code | `HOLD_MS` |
| Codex's MCP client gives its link to Ducter's tools up for good when the home restarts under it. | VERIFIED (D1040) | `design/decisions.md` |
| Sessions live inside the worker's process, so its own update ends them. The home's own tasks live inside the home's. | VERIFIED | `cli/src/worker.ts`, `runner/src/oar.ts` |

## 3. What Roam does

| Claim | Tag | Source |
|---|---|---|
| The agent loop runs on the home, in one process per session. A remote machine is only an environment (files, commands, terminals) behind one interface. | DOCUMENTED, read in code | `apps/roam/docs`, `packages/env/docs` |
| A small daemon (`pi-env`) is put on the machine over SSH by its hash. One framed protocol; request, result, error, event, cancel, ping; what an older daemon has is negotiated in its hello. | DOCUMENTED | `packages/env/docs` |
| A kept terminal lives in a holder process of its own, which outlives the connection and the daemon. It keeps the last 4 MiB of output at absolute offsets; attaching names an offset, replays from it, then goes live, and says how much was skipped. | DOCUMENTED | `packages/env/docs` |
| Ordinary remote commands die when the connection is lost for 30 s; only kept terminals survive. | DOCUMENTED | `packages/env/docs` |
| Under a systemd unit that kills its whole control group, a holder dies with the unit. | DOCUMENTED | `packages/env/docs` |

## 4. Implications for Ducter

1. **Don't move the agent loop home.** Ducter runs other people's agents (Claude Code, Codex, pi) with
   the sign-ins of the computer they run on. Roam's split doesn't fit. INFERRED.
2. **Take the holder and the offsets.** A session belongs to a process that changes rarely; everything
   else attaches to it, names where it stopped, and carries on.
3. **Go further than Roam in two places.** Our output is a record, not a terminal: nothing may be
   skipped, so it is kept until the home has written it down, not in a ring. And a request with an
   effect carries an id, so a reconnect asks what became of it.
4. **systemd:** a holder needs a unit (or scope) of its own.

**Summary.** The link is cut 17 times a day per worker, and each kind of cut has a way to lose output,
an answer or a whole running turn. Roam's holder and offsets are the right shape for the session; its
home-side agent loop is not.
