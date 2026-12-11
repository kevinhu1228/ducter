# 316: The worker link and a 9-minute resume (the M3 Mac and hel, 2026-12-11)

**Question.** On 2026-12-11 the mem-release Auto (task `732hkw6y`, Codex on the author's M3 Mac, a
worker of the home on hel) took 9 minutes to come back after a Slack reaction woke it, and the Mac's
`~/.ducter/worker.log` looked like a link flapping every ~20 s. Why, what in the code makes either
possible, and is the worker↔home link sound: as a protocol on a bad network, as engineering, and as
a security boundary?

**Method.** Read-only, 2026-12-11 00:40–01:30Z. On the Mac: `worker.log` (read, not written), `ps`,
`lsof -p` on the worker and its Codex app-server (process tables only; nothing under `~/.codex` was
opened, listed or run), `pmset -g log`, the worker's LaunchAgent plist. On hel: the Log through
`/tmp/dq.py` (read-only SQLite), `journalctl` for `ducter` and `caddy`, the Caddyfile, `caddy version`.
Code: this repo at `262c4253b` and `@botiverse/oar` 0.141.3 as installed. Small experiments in a
scratch folder with Bun 1.4.2 (a local `Bun.serve` and `WebSocket`, nothing else). Nothing live was
restarted or changed.

Tags: **VERIFIED** = seen in the logs, the process tables, the code, or reproduced here;
**DOCUMENTED** = a vendor's or project's own published description, not re-checked today;
**INFERRED** = our reading.

## 1. What the evidence says

### 1.1 The log is a month, not eleven hours

| Claim | Tag | Source |
|---|---|---|
| `worker.log` has 2,241 lines, no timestamps; created 2026-11-10 09:02, never rotated, mode 0644. | VERIFIED | `stat`, `ls -la` |
| It holds 189 worker processes (189 "Connected" lines: the line is printed once per process), not one. The running worker (pid 25993, up since 2026-12-10 21:36 local) wrote only the last 22 lines, all before 05:36 local. | VERIFIED | `grep -n Connected`, `ps -o lstart`, the plist's `StandardOutPath` |
| So the current process saw 22 drops in 8 h, not one per 20 s. Of all lines, 2,039 are "Lost the connection…; trying again in N s", one per retry. | VERIFIED | `awk` over the file |
| Shape of the drops: runs of "1 s" (each a welcome followed by a drop, since a welcome resets the backoff), and one "1, 2, 4, 8, 16, 30, 30 s" run (a ~1.5 min outage: hel's update to 0.1.209 restarted the home at 16:55:07Z). | VERIFIED (hel's journal and Caddy's "connection refused" lines at 13:12–13:13Z and 16:55Z) |
| Nothing says *why* any socket closed: the worker never logged a close code, and the home logs nothing about worker links. | VERIFIED | `worker.ts` before this change; hel's journal |
| The Mac's traffic to hel goes through a local proxy (the app-server's socket is to `198.18.0.8:443`, a fake-IP range used by TUN-mode proxies; Caddy sees the worker from `179.255.125.205`). A proxy that changes upstream nodes closes long-lived connections. | VERIFIED (addresses) / INFERRED (that this causes some of the "1 s" drops) | `lsof -i`, Caddy's log |
| No system sleep on 12-10/12-11 (caffeinate and UURemote hold assertions for days). | VERIFIED | `pmset -g log` |

The author's own reading (the flapping may be their network) fits: most drops can't be told apart
without the cause, which the link never recorded. What follows judges the design on its merits.

### 1.2 The 9-minute resume

| Claim | Tag | Source |
|---|---|---|
| hel: `residency: provisioning` 00:25:52.552Z (the Slack :ok: woke it), `hot` 00:34:40.278Z, first assistant text 00:34:49Z. Nothing in between: no `toolsDown` retry, no `delivery failed`, no `slow_open` fresh start. | VERIFIED | hel's Log |
| hel's clock is ~66 s ahead of the Mac's (`date -u`: Mac 00:42:35, hel 00:43:41 at the same moment). | VERIFIED | both `date -u` |
| The Codex app-server (pid 9932, parent the worker) started 08:24:49 local = ~00:25:55 hel time: within ~3 s of the start being asked. Its MCP servers (cua-driver, two `node_repl`, context7) started 6 s later. `codex-code-mode-host` started 08:33:45 local = ~00:34:51 hel: the first turn. | VERIFIED | `ps -o lstart` |
| Only one app-server exists: one start, no retry, no second session. | VERIFIED | `ps` |
| The app-server used **5.4 s of CPU in 19 min**: it spent the 9 minutes waiting, not computing. | VERIFIED | `ps -o time` |
| It holds `~/.codex/thread_history_1.sqlite` open at **8.04 GB**, `state_5.sqlite` (17 MB + 4 MB WAL), `logs_2.sqlite` (72 MB + 30 MB WAL), and the thread's rollout (8.9 MB). Codex 0.175.0. | VERIFIED (sizes from `lsof`; no file opened) |
| The worker's link did not drop during the resume: no line after 05:36 local, and a drop would have failed the home's `start` call (`failPending`) and parked the task with `delivery failed`. | VERIFIED |
| OAR's Codex open has no deadline of its own on `thread/resume` (`client.request` without a timeout); only the effort readback has one (10 s). Ducter's home waits `remoteStartMs(180 s)` = 13 min for a worker's resume. | VERIFIED | `oar/dist/runtimes/codex/session.js`, `open.js`; `runner/src/open-wait.ts` |
| What Codex waited on: a lock or I/O on its 8 GB thread-history database (other Codex processes, the author's own app included, share `CODEX_HOME`), or a non-required MCP server's start. Not the model (resume calls none) and not Ducter's own MCP server (required, 30 s cap). | INFERRED: nothing recorded the open's inside; this change makes the next one say how long each step took |

### 1.3 The "MaxListenersExceededWarning"

| Claim | Tag | Source |
|---|---|---|
| Three earlier processes (pids 32985, 81377, 98916) printed "11 error listeners added to [WriteStream]" right after connecting, and the third was followed by a new process (an update restart). | VERIFIED | the log |
| `core/src/download.ts` waited for backpressure with `out.once("drain", res), out.once("error", rej)`: when drain fires the `error` listener stays, one per wait. A release archive or an agent binary waits hundreds of times. | VERIFIED: reproduced in `core/test/download-listeners.test.ts`, the exact warning text, before the fix |
| `process.stdout`/`stderr` are not the stream: piping adds four listener kinds (`unpipe`, `close`, `finish`, `error`), the log shows only `error`. | VERIFIED (experiment) |

## 2. Defects found in code (each with its test)

| # | Defect | Effect | Tag | Fixed |
|---|---|---|---|---|
| A | The home's sockets took Bun's default 16 MB frame. A worker's answer to `shown` (a file up to 25 MB, base64 ≈ 34 MB) or `wbFetch` (16 MB, base64 ≈ 22 MB) closed its own socket: 1006 "Received too big message". | A person opening a big file of a task on a worker cuts that worker's link; a retry cuts it again. | VERIFIED (experiment: 20 MB frame, server closes 1006) | `WS_MAX_FRAME` 64 MB (`core/test/ws-frame-size.test.ts`) |
| B | A dial had no deadline. Bun's `WebSocket` stays CONNECTING when a proxy takes the TCP connection and never answers the upgrade. | A worker can sit "connecting" with nothing logged, and the pinger (started on open) never runs. | VERIFIED (experiment: still CONNECTING at 3 s, no error; closing it then fires `close` 1006) | `DIAL_MS` 30 s (`uplink.test.ts`) |
| C | The home's orphan close (D778) is sent with the id `orphan:<key>`; the worker host returned early on any non-numeric id. | A session no task listens for (a start the drop cut off, a task moved while away) kept running there, approvals off, until the worker restarted. | VERIFIED (code: `workers.ts` and `worker-host.ts` `handle`) | any id answered (`runner/test/worker.test.ts`) |
| D | The pinger cut the socket on any tick ≥ 10 s late ("woke"). A worker too busy to run timers for 10 s (synchronous work in its event loop: a `spawnSync` of `codex mcp list` with a 15 s timeout on a clean Codex start, file scans on welcome) cut a live socket whose answers were waiting unread. | A busy worker drops itself; a busy-on-welcome worker can loop. | VERIFIED (logic) / INFERRED (that it caused any of the 22 drops) | a tick late by < 45 s pings and looks again 5 s later, and logs the stall; ≥ 45 s still redials at once (`uplink.test.ts`) |
| E | The listener leak (§1.3). | Noise; a slow leak per download. | VERIFIED | `drained()` (`download-listeners.test.ts`) |
| F | No time on any line; one line per retry; no close code; the home silent; a session start silent on both sides. | §1 could not be answered from logs. | VERIFIED | see §5 |

## 3. The link from first principles

### 3.1 What it carries, and what each needs

One WebSocket, dialled out by the worker (no inbound port), JSON frames, both directions.

| Traffic | Direction | Size, rate | On a drop today | Needs |
|---|---|---|---|---|
| `hello` / `welcome` | up / down | KBs, once per socket | redone on the next socket | idempotent: it is |
| Requests (`req`/`res`): start, send, interrupt, plan, provision, merge, PR, workbench, files | down / up | bytes to 34 MB; seconds to 13 min | the home fails every pending call at once (`WorkerOfflineError`); the worker finishes the op and its answer is dropped (the hold keeps only session frames) | a non-idempotent op (start, merge, push, PR) must never run twice; a long one should survive a blip |
| Session frames (`ev`, `end`, `cdp`, `perm`) | up | many small, bursts | held 2 min on the worker, flushed in order after the welcome (D293) | order, no loss within the grace: has it |
| Liveness (`ping`/`pong` JSON, WebSocket ping) | both | every 15 s | | detect a dead path in under a minute without false cuts |
| State (`agents`, `mem`, `records`, `handovers`, `abilities`, `ways`) | up / down | small, on change | resent on welcome | last-writer state: fine |
| Tool calls | worker's agent → home `/mcp` over HTTPS, not this socket | | its own HTTP retries | independent of the socket: good |

### 3.2 Conditions

| Condition | What happens now | Verdict |
|---|---|---|
| High latency (300 ms+) | Fine: nothing is chatty; one RTT per op. | fine |
| Packet loss | TCP retransmits; a burst over ~45 s is a dead link on both ends. | fine |
| NAT or proxy idle timeout | Traffic every 15 s each way keeps any timeout ≥ 30 s open. Caddy has no stream timeout by default. | fine |
| A proxy that closes long connections (node switch) | A drop, a welcome 0.5–1 s later; sessions held. Each costs pending calls. | adequate; the pending-call loss is the gap (§4 P2) |
| Wi-Fi switch / new address | The old socket half-open: the home cuts it at 45 s; the worker's pinger at 45 s, or at once if the new socket replaces it first. Sessions held. | adequate |
| Sleep / wake | The Mac app says `sleep`; a late tick ≥ 45 s redials at once (kept); < 45 s now pings and proves within 5 s. | good |
| The home restarting | Every worker dials 1, 2, 4… s; now jittered (half to all of each wait) so they don't arrive in the same second. Sessions past 2 min close and are resumed by id. | adequate |
| Captive portal | TLS fails, the dial fails, backoff to 30 s; a portal that holds the TCP open hung the dial forever before B. | now fine |
| IPv6 broken, IPv4 fine | Bun dials what the resolver gives; no explicit happy-eyeballs. With B, a hung v6 dial ends at 30 s and retries, but it may pick v6 again. | should check (P6) |
| Caddy reload | Caddy closes proxied WebSockets on a config reload unless `stream_close_delay` is set (DOCUMENTED, Caddy docs). hel's Caddy 2.11.9 logged no reload on 12-10/11. | fine; a reload is one drop |

### 3.3 Keepalive and dead-link detection

Both ends ping every 15 s and cut after 45 s of silence; the home also uses WebSocket-level pings
(the home counts each pong: VERIFIED, `splitSockets` `pong → touch`; that Bun's client answers them
without running JS, so a busy worker still does: INFERRED). 15/45 is a sound pair: three missed beats, under a minute to notice, cheap. The flaw
was D: a late timer was read as sleep. Mosh (DOCUMENTED, its paper and source) treats time without
hearing from the peer as the only signal; Tailscale's DERP keeps a connection with periodic
keepalive frames and lets the TCP layer and its own disco pings decide (DOCUMENTED, its docs). Neither
cuts a link because its own process was slow. After the change Ducter doesn't either.

### 3.4 Backoff

1 s doubling to 30 s, reset on a welcome (not on open: a socket that opens and is refused keeps
backing off: good). Jitter was missing (the Mac and web clients already had ±20%, system.md); now
"equal jitter" (half fixed, half random). A worker refused (401) or joined as an app (403) stops.

### 3.5 In-flight calls and a start cut by a drop

- The home rejects pending calls on close at once; the runner treats `WorkerOfflineError` as the
  device being away (`deviceLost`: the words wait, D974/#363), never as the op's failure. Good.
- The worker keeps running the op. For `start` the session is held and named in the next hello's
  `held`; the home, with no listener for that key, closes it (D778), which, with C, now works. So a
  start cut by a drop is **never duplicated** (the home doesn't retry the same key; a later start is a
  new key and a new resume) but its minutes are wasted, and a Codex thread resumed twice in a row
  pays its open twice.
- `merge`, `push`, `openPr` cut mid-way: the op finishes on the worker, the home hears offline, and
  the person's next Go reads the remote state (D973's read-back) before claiming anything. Safe, not
  smooth.

VS Code Remote's protocol (DOCUMENTED, its source: `PersistentProtocol`) numbers every message, acks
them, and replays the unacked ones after a reconnect within a grace (3 h by default), so a blip
loses nothing in flight. Ducter's hold does this for session frames only (no ids, no acks, the
worker's side). §4 P2 extends it to answers.

### 3.6 Away versus slow, and what the person hears

- Away: the socket closed. The home says `away` to each session's runner (residency `offline`,
  "Reconnecting to {device}…"), ends them after 2 min 15 s, and the door says D974's 「它现在没响应」
  only when the worker's link is down (D993).
- Slow: the link is up and a start or a turn takes long. There is no "slow" state: a 9-minute start
  is `provisioning` throughout, and nothing tells the person or the log which step it is in. D993
  fixed the words; the steps now come back with the answer (§5), but only at the end (P4).

### 3.7 Caddy in front of hel

`reverse_proxy 127.0.0.1:7777` with no options: WebSocket upgrades pass through, `X-Forwarded-For`
is added (which is how the home knows the socket isn't local: VERIFIED, `isLocalRequest`), no read or
stream timeout, no frame-size limit (DOCUMENTED, Caddy docs). Caddy logs only errors: the
connection-refused lines during home restarts are the only trace of worker dials. Nothing in Caddy
explains a flap.

### 3.8 Engineering quality

Good: one outbound socket, token-authenticated, liveness on both ends, a grace that keeps sessions
across blips, a hello that reconciles state, fakes for every piece (`uplink.ts` on a fake clock,
`workers.ts` with fake sockets). Weak: the socket loop in `worker.ts` is one 120-line closure, untested
end to end (its parts are); the worker runs synchronous work on the event loop that also carries the
link (D); answers and session frames have different delivery guarantees; and until today neither
end could say why a link went.

## 4. Security review

| # | Area | Finding | Evidence | Rating |
|---|---|---|---|---|
| S1 | Pairing | A one-time 8-character code (30-letter alphabet, ~39 bits), 10 min, 10 wrong tries per address and 30 in all before every code is void; traded at `POST /pair` for a long-lived `dvc.` token. Only SHA-256 of codes and tokens is kept (`devices.db`, 0600). | `auth.ts` header and constants | fine |
| S2 | Worker → home auth | `Authorization: Bearer dvc.…` on `/worker`, also over loopback (a worker token never rides "local trust"). A worker token opens only `/worker` and `/mcp`. | `auth.ts` `check`, `workers.ts` `deviceRoutes` | fine |
| S3 | Revocation, a lost Mac | `ducter devices revoke` marks the device; a 10 s sweep closes its live socket (`CLOSE_REVOKED`), the next dial gets 401 and the worker stops. | `splitSockets` sweep, `worker.ts` 401 → `refused` | fine |
| S4 | Rotation | A device token never expires or rotates. A copied `worker.json` works until revoked. | no rotation code | should fix (P7) |
| S5 | Home → worker auth | TLS with the system's CAs (Bun's default; no `rejectUnauthorized`/`NODE_TLS_REJECT_UNAUTHORIZED` anywhere in `packages/`). The pinned key (D293 `fp`) decides which way to use and is checked at pairing, but the socket in use is not bound to it: any valid certificate for the domain is enough. | `reach-verify.ts`, `pickWay`, `grep` | should fix (P8) |
| S6 | Plaintext | `ducter worker http://<lan-ip>:7777` is accepted (only bare addresses default to https), and the bearer token then crosses the network in clear. Nothing adds `lan` ways yet; the home could send an http way in `ways`. The D293 proof isn't bound to the URL or channel, so on plaintext it can be relayed. | `parseJoin`, `reach.ts` | should fix (P9) |
| S7 | A compromised home | Can run anything on every worker: sessions run with approvals off (D16), plus clone, move the Ducter folder, write the gate pin, take sealed keys, install agents. Updates come only from official hosts (`allowUrl`). This is the trust model (the home is the person's own), but a session's `cwd` isn't confined to `DUCTER_FOLDER_ROOTS` the way `browse`/`folderInfo` are. | `worker-host.ts` ops | fine by design; the cwd gap should fix (P10) |
| S8 | A compromised worker | Reaches only its own sessions (frames are looked up in its own device's state), its tasks' `/mcp` (per-task HMAC role tokens it was given), and its own card's facts (a hello can't rename it). It can put words in its tasks' Log, which the partner reads (as from any agent). | `workers.ts` `message`, `auth.ts` | fine |
| S9 | Size and rate | A frame may now be 64 MB and nothing limits frames per second, so a paired device can push memory on the home. | `WS_MAX_FRAME`, no rate code | should fix, low (P11) |
| S10 | Replay | Frames carry no sequence or nonce; TLS prevents replay on https ways. On plaintext (S6) a captured hello or request could be replayed. | | fine on TLS; follows S6 |
| S11 | Origin | `/worker` needs a token (browsers can't set `Authorization` on a WebSocket). Local `/ws` is token-free only from the same origin and a loopback Host (`sameOriginWs`, `isLocalRequest`), which also stops DNS rebinding. | `core.ts`, `auth.ts` | fine |
| S12 | Secrets in logs | Tokens and codes are never logged (`auth.ts`); keys from the shelf are masked in session events (D539). The new lines carry device names, versions, folders, close codes and error text (OAR redacts MCP credentials in its errors). `worker.log` is 0644 (readable by other users of the Mac). | new code; `ls -la` | fine; the 0644 file should fix, low (P12) |

**Must-fix items found:** A (a link a normal action can cut), B (a link that can hang without a word)
and C (a session left running with approvals off after the home asked to close it). All three are
small and fixed here with tests; none changes the wire format.

## 5. What this change does (D-PENDING-LINK)

1. Every line the worker writes under a service starts with its ISO time (stdout, stderr, the
   console and Bun's own warnings).
2. An outage is two lines: when the link went (close code and reason, or the pinger's verdict, and
   how long it had been up) and when it is back (how long, how many dials). No line per retry.
3. A session start logs its steps and durations on the worker (runtime, installation, prepare,
   their servers, the open, Mem's context) and sends them back with its answer (a new optional
   `steps` field; an older home ignores it). The home writes one raw `open` line in the task's Log
   (its own steps: prepare, the agent update wait, the start round trip; and the worker's inside it)
   and, when it took 30 s or more or failed, a line in its journal.
4. The home's journal says when a worker connects (version, way), is replaced, and closes (code,
   reason, how long it was up).
5. Fixes A–E (§2) and jittered backoff.

Backward compatibility: no frame changes shape. A new worker on an old home: `steps` is ignored, an
orphan close (never sent by a home before D778) is answered. A new home with an old worker: no
`steps` (the Log line has the home's steps only); the larger frame limit only accepts more.

## 6. Proposals (not built)

| # | Proposal | Gain | Cost / tradeoff |
|---|---|---|---|
| P1 | Move the worker's synchronous work off the link's event loop (async `codex mcp list`; `records.view()` and handover scans in a worker thread). | No stall at all, not only no false cut. | A few call sites; `codexLeftoverServers` becomes async. |
| P2 | Answers survive a blip: the worker's hold keeps `res` frames too, and the home keeps pending calls through the grace (fails them on `lost`, not `away`). | A start, merge or PR in flight when a proxy drops the link completes instead of being redone. | An old worker never sends the held answer: the home's call then waits its full timeout instead of failing fast; gate on the hello's version. |
| P3 | Adopt a start cut by a drop: the home remembers start keys in flight; a hello that holds one reattaches it instead of closing it. | A 9-minute resume isn't thrown away by a 1 s blip. | Needs P2's answer, or the start's result resent with the hello. |
| P4 | A start says its step while it runs (`{t:"starting", key, step}`), so a slow start reads "opening Codex's thread (2 m)" on the card and in the door. | The person sees slow, not away. | New frame; an old home answers `error` to an unknown frame (harmless, but gate on version). |
| P5 | A deadline for Codex's own open with the step it was on, from OAR (an upstream PR: `thread/resume` has none). | A stuck resume fails into D804's fresh session instead of 13 min of waiting. | OAR change; choosing the wait for an 8 GB history. |
| P6 | Happy-eyeballs dialing (try v4 and v6, keep the first). | No 30 s penalty on a broken v6 path. | Bun's `WebSocket` doesn't expose it; dial by address with SNI. |
| P7 | Token rotation: the welcome hands a fresh token, the old one valid until the next welcome. | A copied `worker.json` dies on the next reconnect. | A token write per welcome; a crash between the two needs the old one kept. |
| P8 | Bind the socket to the pinned key: the hello carries a nonce, the welcome a signature over it and the socket's way. | A mis-issued certificate or a TLS-terminating middlebox can't impersonate the home. | Old homes send no signature: verify only when present, then require it after a version. |
| P9 | Refuse a plaintext address for a worker unless it is loopback or a tailnet address; bind the D293 challenge to the URL. | The token never crosses a network in clear. | Breaks an http-on-LAN setup someone may have. |
| P10 | Confine a session's `cwd` on a worker to `DUCTER_FOLDER_ROOTS` when set. | The worker's own limit holds for tasks too. | Must accept existing projects and worktrees there. |
| P11 | A per-device frame budget on the home (bytes per second, frames per second), cut with a close code the worker logs. | A runaway or hostile worker can't fill the home's memory. | Tuning so a big workbench fetch isn't cut. |
| P12 | `worker.log` created 0600 and rotated at a few MB (or written by the worker, not launchd). | Paths and names not readable by other users; a bounded file. | The plist's `StandardOutPath` creates it; the worker would chmod it. |

## Implications for Ducter

- The link's design (one outbound socket, 15/45 liveness both ends, a 2-minute hold, a reconciling
  hello) is sound and matches how proven systems handle flaky links; its gaps were observability and
  three concrete defects, not the shape.
- A worker's own slowness must never look like a dead link: the pinger now proves before it cuts,
  and P1 removes the slowness.
- The next slow start explains itself: the worker's steps land in the task's Log. If it is Codex's
  `thread/resume` again, the 8 GB `thread_history_1.sqlite` is the first suspect, and P5 is the fix
  that belongs upstream.
- Security: the boundary is right (a worker reaches only its own; the home is trusted by design).
  The should-fixes are token rotation, binding the socket to the pinned key, and refusing plaintext.

## Summary

The "flap every 20 s" was a month of 189 processes in one untimed log; the running worker dropped 22
times in 8 h, causes unrecorded, the Mac's proxy a likely part. The 9-minute resume happened with the
link up and the Codex app-server idle (5 s of CPU) on an 8 GB thread-history database: a wait inside
Codex's open, unrecorded. Found and fixed with tests: frames over 16 MB cut the link (64 MB now), a
dial could hang forever (30 s deadline), the home's orphan close never reached the worker, a late
timer cut live sockets (prove first), and a listener leak in downloads. Added: timestamps, one line
per outage with its cause, a session start's steps on both sides, worker links in the home's journal,
jittered backoff. Twelve proposals, three of them security (rotation, key-bound socket, no plaintext).
