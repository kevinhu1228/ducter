# 272: Nowledge Bridge and Mem's command line at nmem 0.10.129

What changed in `nmem` between the last public study (research/243, nmem 0.10.125; research/258
read 0.10.126) and the installed **nmem 0.10.129**, read only from its own help, and what it means
for Ducter's three people. The question the lead asked first: should Ducter now talk to a person's
*named* Claude Code or Codex window, or should a terminal reach one Ducter task directly, given
that `design/bridge.md` ("The one idea") makes the persona's Agent mailbox the only address?

**Method.** On 2026-12-05 a script ran `nmem <path> --help` for every command and subcommand that
`nmem --help` lists, recursively: 392 help pages, plus `nmem --version` (`nmem 0.10.129`). Nothing
else was run. No Bridge or memory verb was called, nothing was sent, prepared, subscribed or
watched, no inbox was read, and `~/.nowledge-mem` and `~/.ducter` were not opened. The help pages
are kept outside git under `.shots/research/nmem-0.10.129-help/` (D75). Ducter's side was read at
`origin/main` `9535e10df`: `packages/partner/src/bridge.ts`, `packages/core/src/bridge-link.ts`,
`packages/core/src/mem-files.ts`, `packages/runner/src/mem-steps.ts`,
`packages/cli/src/live-check/checks.ts` and the test fake `packages/partner/eval/fake-bridge-nmem.ts`.

Tags: **VERIFIED** = seen in 0.10.129's help on this Mac, or in Ducter's code at `9535e10df`.
**DOCUMENTED** = stated in earlier research (243, 247, 258, and the private 0.10.126 and 0.10.127
notes, which carry concepts and interfaces only) or in Ducter's design notes. **INFERRED** =
reasoned, not seen. No 0.10.125 help dump was kept, so "new since 0.10.125" rests on those reports'
verb lists (DOCUMENTED). Where they don't settle it, this report says "present at 0.10.129".

## 1. What is new or changed (help only)

| # | Change | Evidence | Since |
|---|---|---|---|
| N1 | **Named windows come back from plain `bridge contacts`.** `bridge --help`: "Find an Agent or a published native window with `bridge contacts --query <name>`". `contacts --help`: "An exact name also finds windows their owners have made discoverable … Agent Cards and named-window matches have separate pages", with `--window-cursor` "Continue named windows in the one Space supplied by the returned arguments". | VERIFIED | 0.10.126 had the flag (DOCUMENTED, research/258 §0). The top-level line naming windows is new after 0.10.127 (INFERRED: research/private/259 expected it in 0.10.128) |
| N2 | **A window names itself, and only its owner opts it in.** `bridge session --host <codex\|claude-code> --session-id <id> prepare --name <DISPLAY_NAME>` "Make this session discoverable under this exact display name in its Space"; `--discover-from authorized-spaces\|this-space`. `session find <NAME>` "Find named native sessions in this session's approved Space without preparing or sending". | VERIFIED | research/243 B3 found no `--name` at 0.10.125; present at 0.10.126 (DOCUMENTED, 258) |
| N3 | **`bridge session` belongs to a native host only.** Every `session` verb requires `--host` (only `codex` or `claude-code`) and `--session-id` "Actual native session correlation, never an authentication secret". `session send` goes "to a public native-session contact". | VERIFIED | unchanged in kind |
| N4 | **Mem's local mail hints for a host session.** `bridge notices` now lists `check` ("Consume fresh local Agent-mailbox hints for this active host session; no network request", `--host --session-id --event turn\|tool`) and `open-reply <TOKEN>` ("Open a reply returned to this host session by the local observer"), beside `subscribe`, `unsubscribe`, `watch`, `status`, `reset`. | VERIFIED | 0.10.121 had `subscribe/unsubscribe/watch/status/reset` (DOCUMENTED, research/161). `check` was seen at 0.10.126 (258); `open-reply` is not in any earlier report |
| N5 | **`contact-status <CONTACT>`**: "Observe one known contact's mailbox capability in the selected Space"; the argument is "The identity_contact from a discovery card in this Space"; `--watch`. | VERIFIED | present since 0.10.124 (research/237). On Local, answers `{event: "contact_snapshot", mailbox_state, reader_state}` (DOCUMENTED, research/private/259 §5.7). Not live-checked on Cloud since its 400 (bridge.md) |
| N6 | **`nmem mcp`**: "Serve MCP over stdio using this device's current Mem connection". | VERIFIED | new: research/243 B6 VERIFIED it unrecognized at 0.10.125 |
| N7 | **`nmem connectors {actions, show, read}`**: "Discover and run granted Cloud connector reads over HTTP"; `read <ACTION_ID> --repository --terms [--page]`. | VERIFIED | new: absent from research/202's full top-level list (0.10.122) and from 258 |
| N8 | **Session capture as a durable queue.** `threads capture --from <HOST> --session-id <id>` "Durably enqueue automatic session capture and return immediately" (`--transcript-path`, `--sync`, `--space`, `--agent-id`); `threads capture-status --queue-key` "Read content-free upload state"; `threads save --checkpointed` "Resume automatic capture from a durable, acknowledged checkpoint. Intended for lifecycle hooks"; `hook capture` reads one host hook observation from stdin. `threads save --agent-id`: "Provenance `source_app` never selects an identity". | VERIFIED | present at 0.10.129; not in 243/247/258 lists (INFERRED new or newly relevant) |
| N9 | `connections revoke --device-only` "Forget the saved connection on this device only"; `connections reconnect <id>` "Restore the exact Cloud connection explicitly forgotten on this device". | VERIFIED | 0.10.127 (DOCUMENTED, private 259) |
| N10 | `ask --ephemeral` "Answer without writing the question and answer to Timeline"; `working-memory history` and `--date` (archived days); `agents card list/show` (public Agent Cards in one exact Space); `nmem tasks` (read-only view of Mem's own running and scheduled work). | VERIFIED | present at 0.10.129; when each arrived is not established |
| N11 | **Still absent:** `memories feedback` (`nmem m --help` lists identity, search, add, show, list, update, delete, archive, forget, deprecate, supersede, move, reclassify-types, link, evolves). | VERIFIED | same as 0.10.126 (DOCUMENTED) |

## 2. Does anything Ducter runs today break?

**No breaking change found.** VERIFIED as follows:

- **Every flag Ducter passes to nmem still exists.** The `"--flag"` literals in the 50 source files
  that mention `nmem` were checked against the 392 help pages. Every nmem flag is present. The one
  verb that is missing, `m feedback --verdict`, was missing before too, and Ducter offers it only
  when `m --help` lists it (`packages/partner/src/memory.ts`).
- **Every help phrase Ducter detects capabilities by still matches:**
  - `inbox --help` still says "identity mail across", `--watch`, and `--wait` "Wait up to five
    seconds", which `inboxShapeIn` reads as 5. It has no `--all-spaces`.
  - `notices --help` still lists `status`.
  - `connections list --help` has `--include-activity`.
  - `connections connect --help` has `--device-label`.
  - `send --help` has `--request-id`.
  - `follow --help` exists.
- **Named-window matches are dropped without harm.** `contactsOf` (`packages/partner/src/bridge.ts`)
  reads only `contacts[]`/`cards[]`. Window matches come on a page of their own (N1), so today they
  are dropped. The result is that "ask the window called review" finds nobody. A wrong recipient
  can't result. INFERRED risk: if a window match ever arrived inside `contacts[]`, it would be
  offered as an agent named by its card ("Bridge agent", per D559).
- **The test fake is out of date.** The comment for D559 in `fake-bridge-nmem.ts` says a native
  session "is in no `contacts` answer … reached only by a reply on a message it sent". 0.10.129's
  help says the opposite for a window whose owner opted it in. The fake has no named windows,
  implements only `notices status`, and has no `contact-status`. This affects how far the tests
  can be trusted, not runtime.
- **One semantic watch item (INFERRED).** `notices subscribe` attaches "an actual host session" to
  the approved Context. A Ducter task runs as a Claude Code or Codex session *as the persona*
  (D168). If the person's Mem plugin ever subscribed every session by itself, a task would get hints
  for the partner's own mail, which would make a second reader against D494's one receiver. Today
  subscribing is explicit, so nothing is wrong. Ducter already reads `notices status` once per
  connection (D400) and could notice it.

## 3. The two directions of native-session collaboration

### 3a. The partner sends to the person's named window: **adopt** (challenges nothing in bridge.md)

`design/bridge.md` keeps the **persona's Agent mailbox as Ducter's address**: its sessions are
caches that get re-cut, so an address bound to one would go stale (principle 4). That reasoning is
about *Ducter's* address. It says nothing against Ducter *sending to* someone else's window. With
N1 + N2 the window's owner (the person) gives the window a stable name inside their own terminal,
and per research/243 B3 (DOCUMENTED) a restart, a rename or a namesake never takes its mail. The
partner, still speaking as the persona's Agent identity, finds it with the `contacts` call it
already makes and sends to the handle Mem returned. The `bridge send --help` line "Send to returned
contact handles" says it accepts whatever discovery returned. That an identity send reaches a window
handle is INFERRED, and is the first live check.

- **Who:** the heavy multi-agent developer with three Claude Code windows open, one of which holds
  the context ("问问我终端里叫 review 的那个 Claude，那个 PR 今晚能提吗").
- **Feel:**
  - *Before:* the partner reaches "your Claude Code" (the identity), and whichever window reads
    first answers, possibly the wrong one.
  - *After:* the card names the exact window, 「发给你终端里叫「review」的 Claude Code？」, and the
    answer comes from the session that knows. That is 惊喜 the first time, then 好用. It is also
    放心, because only a name the owner published can be chosen.
- **How it starts:** nothing changes in Ducter for the person. The window's name is set where the
  window lives, through Mem's own plugin skill. The partner learns names only from discovery and
  never guesses one (S2's rule).
- **Words:** the card names it by the person's own name for it plus its host, with no new noun.
  窗口 / window already means a context window in the glossary (`product-model.md`, the context
  ring), so "window" stays a word for builders only (VERIFIED, the glossary).
- **The consumer and the fresh user** never meet it. No window is named, so no card changes. No
  word is added for them.

### 3b. A terminal reaches one Ducter task directly: **don't** (confirms bridge.md)

A Ducter task could `session prepare --name "<task title>"` from inside its own Claude Code session
(N3 allows exactly that). Recommended **no**:

1. A task's session id changes when it is resumed or re-cut (principle 4). Its name would then
   point at a dead session, or it would need re-preparing on every re-cut, which Ducter would have
   to keep in step.
2. Attention aggregates in one partner (one needs-you count; the user talks to one partner). A
   second receiver per task breaks D494 and the Log as the bus.
3. Pi and ACP agents can't be native hosts at all (`--host` is `codex|claude-code` only, N3), so
   only some tasks would be addressable.

The person's real need ("tell the CI task to also fix the flaky test") is met by the partner: the
message goes to the persona's mailbox and names the task, and the partner continues the matching
task (continuity-first). `bridge.md` already lists "a new message from another agent addressed to a
task by name" as *Not yet*. That item, not a per-task mailbox, is the fix.

### 3c. `--return-host`, `notices check` and `open-reply`: nothing to build, one live check

When the person's Claude Code hands work to Ducter (J1) with `--return-host claude-code`, Mem's
local observer can route Ducter's correlated reply back to *that* session (N4 `open-reply`). From
the help this needs nothing from Ducter, because Ducter already answers with `bridge reply` on the
original message (J2). That it actually lands in the asking window is INFERRED. Worth one live look
in the next Bridge trial, since it would make J1's result appear where the question was asked.
`notices check` is a hook-time hint *for a host session* with no network call. Ducter's home is not
a host session and already waits/watches its inbox, so it gains nothing.

## 4. `contact-status`: before the card, not after the silence

Today S2 sends and, after two hours of silence, S3 says it "may have stopped" (bridge.md S3).
`contact-status <identity_contact>` returns a mailbox capability for one known contact (N5;
`mailbox_state`, `reader_state` on Local, DOCUMENTED). Read once when the card is drawn, it could
let the card say **它现在收不到，开着的时候才会看到 / It can't receive right now; it'll see this when
it's back** instead of letting the person find out two hours later.

- **Who:** the developer, and the consumer whose one Codex is rarely open.
- **Feel:** 放心. The card tells the truth before the Go.
- **How it starts:** it is just a line on the card S2 already shows.
- **Limits:** the argument is an *identity* contact, so it may not apply to a named window
  (INFERRED). Cloud answered 400 on 2026-11-26 (bridge.md), so a live read comes first, and an
  unknown answer says nothing (D619's rule: missing is unknown, never "offline").

## 5. Mem itself: what would deepen Ducter ↔ Mem

| # | Capability | Who / moment | Value | Evidence |
|---|---|---|---|---|
| M-a | **`nmem mcp` (stdio)** (N6). A task on a worker computer gets Mem's MCP through the relay's `NMEM_API_URL` instead of a fixed `127.0.0.1:14242/mcp` (research/243 B6; D393's "Codex's plugin is not carried elsewhere"). The partner could also reach Mem's MCP-only tools (`memory_feedback`, so 这条不对 / 忘掉 finally tells Mem; `check_claims`) without waiting for CLI verbs. | The developer with tasks on hel; the consumer who corrects a memory and expects every tool to stop repeating it | High (fixes M1 from research/243, open for a week) | VERIFIED the verb; which tools it serves is INFERRED (Mem's MCP tool list; not run) |
| M-b | **Durable capture** (N8). Ducter's runner runs a full `t save --from <host> --session-id <id> -p <cwd>` after every turn (`packages/runner/src/mem-steps.ts` `saveThread`/`threadSaver`). `threads capture` enqueues and returns at once, `--checkpointed` resumes from an acknowledged checkpoint, and `capture-status` reports upload state without content. | Every task: its conversation reaches Mem even while Mem is away, and the turn end costs less | Medium, low risk | VERIFIED (help); queue semantics DOCUMENTED only by the help line |
| M-c | `ask --ephemeral` (N10): a grounded answer that writes nothing to Mem's Timeline | The partner's 「你记得…吗」 across memories, threads and artifacts | Low–medium; the partner already searches | VERIFIED (help) |
| M-d | `working-memory history` / `--date` | "上周这个时候我在忙什么" | Low | VERIFIED |
| M-e | `nmem connectors` (N7): Mem Cloud's granted connector reads | Overlaps Ducter's own connections; no person's moment found | None now | VERIFIED |
| M-f | `memories feedback` | Still CLI-absent (N11); M-a is the way round it | — | VERIFIED |

## Implications for Ducter

Ranked by value to the person:

1. **The partner can ask the person's named window (3a).** For the heavy developer, the question
   reaches the session that holds the context. It starts with the person naming a window in their
   own terminal. Ducter reads window matches from the `contacts` call it already makes, shows them
   as their own kind of recipient on S2's card, and sends only to a returned handle. It needs a
   live check that an identity send reaches a window handle, then a D175 eval for the changed tool
   description. The fake must learn named windows first.
2. **`nmem mcp` behind the relay, and memory feedback through it (M-a).** For the consumer: a
   correction made in Ducter sticks in every tool. For the developer: tasks on other computers get
   Mem's MCP. It starts with no setup, because the relay already carries `NMEM_API_URL`. The first
   step is to read which tools `nmem mcp` serves (one `tools/list` against a scratch Mem, with the
   author's Go).
3. **`contact-status` on the S2 card (§4).** 放心 before the Go rather than a guess two hours later.
   Gated on one live Cloud read.
4. **Durable, cheaper task capture (M-b).** Invisible when it works. It makes "Mem is first-class"
   hold across Mem restarts.
5. **Confirmed, not built:** no per-task native mailbox (3b). The persona stays the one address. The
   open item is the partner routing a message that names a task (bridge.md *Not yet*).
6. **Live check only:** `--return-host` replies landing in the asking window (3c).

Nothing breaks: every argv and help phrase Ducter relies on still holds at 0.10.129. The fake nmem
should be brought up to date: named windows in `contacts`, `contact-status`, and `notices check`
refused as not Ducter's.

## Summary

nmem 0.10.129 changes nothing Ducter calls. Its news for Ducter is that a person's own Claude Code
or Codex window, once its owner names it, is found by the plain `bridge contacts` that the partner
already runs. `nmem mcp` serves Mem's MCP over stdio. Session capture became a durable queue. The
persona's Agent mailbox stays Ducter's only address (bridge.md confirmed), and a task gets no
mailbox of its own. Recommended order: named windows as S2 recipients (live check, fake, eval);
then `nmem mcp` through the relay, with memory feedback over it; then `contact-status` on the card
and durable capture.
