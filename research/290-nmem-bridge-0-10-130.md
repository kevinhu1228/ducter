# 290: Nowledge Bridge at nmem 0.10.130, and what Ducter still leaves unused

What `nmem` 0.10.130 offers for Bridge, read only from its own help, against what Ducter runs today
(`origin/main` `016f72abf`). The question: which of Bridge's newer verbs and flags (`follow`,
`--return-host`, `connections list/revoke`, `notices`) should Ducter adopt next, and which on purpose
not.

**Method.** On 2026-12-06 the installed `nmem --version` said `nmem 0.10.130`. A script re-read
`--help` for every one of the 392 command paths that research/272 dumped at 0.10.129 and compared
the two dumps byte for byte. The 0.10.130 pages are kept outside git under
`.shots/research/nmem-0.10.130-help/` (D75), next to research/272's. Nothing else was run: no Bridge
verb, no inbox or contacts read, nothing sent, opened, prepared, subscribed, followed or revoked, and
`~/.nowledge-mem` and `~/.ducter` were not opened. Ducter's side was read in
`packages/partner/src/{bridge,bridge-out,partner}.ts` and `packages/core/src/bridge-link.ts`.

Tags: **VERIFIED** = seen in 0.10.130's help on this Mac, or in Ducter's code at `016f72abf`.
**DOCUMENTED** = stated in earlier research (237, 243, 272) or in Ducter's design notes.
**INFERRED** = reasoned, not seen.

## 1. What changed between 0.10.129 and 0.10.130

| Page | Change | Evidence |
|---|---|---|
| every `nmem bridge …` page (33 of them) | **none**: byte-identical | VERIFIED |
| `nmem agents` | new `draft`: "Draft an AI Identity's soul with the model. Nothing is stored: review the draft, then create the identity with `enroll --from-draft`" | VERIFIED |
| `nmem agents enroll`, `nmem agents set` | new `--from-draft <FILE>`: "a file written by `nmem agents draft --out`. Its soul (and the materials it was drafted from) are stored with the new identity in the same write" | VERIFIED |
| `nmem repair` | new `--retain-orphan-shadow`; `--confirm-unrecovered-writes` now names "WAL or shadow records" | VERIFIED |
| the other 386 pages | none | VERIFIED |

Only the 392 paths known at 0.10.129 were compared; a new path under a parent whose own page did not
change cannot exist (clap lists every subcommand on its parent's page), and the only parent that
changed is `agents` (`draft`). VERIFIED.

So Bridge itself is as research/272 read it. The question is what Ducter has not yet taken from it.

## 2. The Bridge surface, verb by verb, against Ducter

| Verb or flag (0.10.130 help) | What the help says | Ducter today | Tag |
|---|---|---|---|
| `follow <OPERATION>` | "Follow one original in its exact Space without opening or acknowledging mail"; observes "one original's receipt and correlated reply" | D656: one scan, `--max-pages 3`, only for a resting task's own unanswered question, before the inbox read; the person's own asks never followed | VERIFIED |
| `follow --wait <S>` | "Bound the entire observation in seconds (default: one scan, at most 30s)" | not used | VERIFIED |
| `follow --max-pages <N>` | "Total inbox page budget, including repeat scans while waiting [default: 5]" | 3 | VERIFIED |
| `follow --cursor` | "Continue only with the cursor returned by this operation's follow result" | not used | VERIFIED |
| `follow --repair-return-route` | "Repair an existing local return route; never changes its host owner or sends" | not used | VERIFIED |
| global `--return-host claude-code\|codex` | "Return correlated Bridge replies to the invoking integration's native session" | not used; D656 named it and declined (D494) | VERIFIED |
| `inbox --wait` | "Wait up to five seconds … To wait in one Space for a sent operation, use bridge follow instead" | used (D335, D400's 5 s clamp) | VERIFIED |
| `inbox --watch`, `--progress` | watch "never acknowledges mail"; progress "preliminary space_page JSON lines" | watch used (D400); progress not | VERIFIED |
| `connections list --include-activity` | "connection kind and optional device activity in version two JSON" | used: D433 last-seen, D784 device label, D560 `client_label` | VERIFIED |
| `connections revoke [--device-only]` | "Revoke one own connection without changing the Mem login" | used: Settings' 断开 for this home, D324 ending other homes' connections on the person's tap, a helper's connection | VERIFIED |
| `connections reconnect <id>` | "Restore the exact Cloud connection explicitly forgotten on this device" | not used (Ducter never forgets device-only) | VERIFIED |
| `contact-status <CONTACT> [--watch]` | "Observe one known contact's mailbox capability" | D848: one read, no watch, on S2's card | VERIFIED |
| `contacts` named-window pages | "An exact name also finds windows their owners have made discoverable" | D848: read as recipients | VERIFIED |
| `notices check / open-reply / subscribe / watch` | "for this active host session", "returned to this host session by the local observer" | only `notices status` read (D400); the rest is for a host session, not the home | VERIFIED |
| `session …` | "Collaborate with a particular native Codex or Claude Code session"; `--host` is `codex` or `claude-code` only | not used by the home; tasks run with `NMEM_BRIDGE_SESSION_MAILBOX=0` (D555) | VERIFIED |
| `outbox`, `inspect`, `resume` | "after an uncertain response", "never sends a replacement" | used by D106's recovery and D619's receipts | VERIFIED |

## 3. The gaps, judged

### 3a. S3 says "hasn't answered" from the inbox alone: the strongest gap

S3 (D110) tells the person, after two hours, that an agent has not answered what they asked. That
line is a claim about one message. Today it rests on what the inbox reads returned (Log facts:
no `bridge_msg` in reply). The inbox is a broad read with known blind spots: on Local a wait or
watch reads the Context's unscoped inbox and was seen to miss another Space's mail (D784,
research/private/259 §5.4, DOCUMENTED); a check reads a bounded number of pages (D367: 25 pages of 20
by default, VERIFIED in `bridge.ts`). `follow` is the read *about
that very message*, in its own Space, and its own help says so: "To wait in one Space for a sent
operation, use bridge follow instead" (VERIFIED, on `inbox --wait`).

So: before S3's line, follow each original the line names, once. A reply found there is delivered as
any answer and the line is not said; nothing found, a failure, or a shape the branch doesn't read
leaves the line as it was. Who: the developer whose terminal answered in the other Space, and the
consumer told "your Codex hasn't answered" when it had. Felt before: 不放心, a false "it may have
stopped". After: 放心, the line is only said after the one read that is about that message. How it
starts: nothing to set up; it runs only where the CLI lists `follow`, behind the help read D656
already caches. Cost: one local CLI call per original, once, only at the moment the line would be
said (never a poll).

### 3b. `follow --wait`: not now

`--wait` holds one observation up to 30 s. The partner's check already long-polls the inbox (D335)
or watches it (D400); a 30 s follow inside the check would hold the check open per original. Where a
wait would help (a fresh send's answer in the first minute) D335's +10 s, 30 s, 1 min and 2 min checks
cover it. INFERRED: adopting it would add latency without a moment it serves.

### 3c. `--return-host`: deliberately not, for the home or for tasks

`--return-host` routes a correlated reply to "the invoking integration's native session", and only
`claude-code` and `codex` are hosts. Two places it could go:

- **The home's sends (S2 and a task's carried message).** The home is not a native session; the
  persona's Agent mailbox is the one receiver (D494), and replies are read there and routed to the
  task or the person by Ducter. Routing them to a window would take them out of that one place.
- **A task Ducter starts in Claude Code or Codex.** A task runs as the persona with the automatic
  session turned off (`NMEM_BRIDGE_SESSION_MAILBOX=0`, D555), because a session mailbox under the
  persona's identity is the second reader research/211 found. A return route to the task's window
  would bring that reader back, and the window is a cache that is re-cut (principle 4): a route bound
  to it goes stale. D448/D494 already deliver a task's answer into the task.

Where it does matter is on the *other* side: the person's own Claude Code that asks Ducter with
`--return-host claude-code` gets Ducter's reply back in that window. Ducter answers with `bridge
reply` on the original (J2), which is what a correlated reply is, so nothing is owed in code
(research/272 §3c, INFERRED). The live check that it lands in the asking window stays owed.

`follow --repair-return-route` repairs such a route; Ducter makes none, so it has nothing to repair.

### 3d. Connections in Settings: already built

Settings › Memory's Bridge row lists the home's connection and its computer, ends this home's
(`connections revoke`), and on the person's tap ends other homes' connections for the same
identity (D324), with last-seen from `--include-activity` (D433) and the device label (D784).
VERIFIED in `bridge-link.ts`. `--device-only` and `reconnect` serve a person who wants to forget a
connection on one device and keep it in Mem; no scenario asks for it yet.

### 3e. Outside Bridge: `agents draft`

`agents draft` / `enroll --from-draft` let an identity's "soul" be drafted by Mem's model and stored
in the same write. Ducter enrolls its partner's identity with a fixed description
(`packages/core/src/mem-identity.ts`: `agents enroll … --source-app ducter --description …`,
VERIFIED). Whether that identity should carry the partner's own character as its soul, through
`--from-draft`, is an identity question, not Bridge's; noted for `design/todo.md`, not judged here.

## 4. What stays unverified

- **Tried live, read only, on hel (nmem 0.10.129, 2026-12-06):** `bridge follow <operation> --max-pages 3
  --json` on each of the home's 15 sent operations. All 15 exit 1 with `cloud_mailbox_send_original_body_unavailable`
  (HTTP 410): "The stored send body was removed. Preserve the original send identity; this does not settle its
  earlier outcome." (VERIFIED). Mem keeps a sent body only for a while, and `follow` refuses once it is gone, so
  for an old original S3's look falls back to the line as before (that is the built path, a failed call). A
  reply's correlation should not need the body: asked of Mem as an issue. The success shape is still unread.
- **The `follow` answer's JSON** is still INFERRED (D656: `{replies: [{message, in_reply_to, body,
  sender, created_at_us}]}`); no real answer has been read. The new look inherits D656's rule: an
  answer whose shape isn't read takes nothing, so a wrong guess costs only the old behaviour. One
  read-only `follow --json` on a real original is still owed (`design/todo.md`).
- **The receipt in `follow`'s answer** ("receipt and correlated reply") is not read; D619's receipts
  stay on the inbox's `outgoing[]`.
- **`--return-host` landing in the asking window** (3c): owed to the next live Bridge pass.

## Implications for Ducter

1. **Build now:** S3 looks with `follow` before it says an agent hasn't answered (3a). Partner only;
   no new words, no client change, no tool or persona text (no D175 eval).
2. **Decline, with reasons recorded:** `follow --wait` (3b) and `--return-host` for the home and for
   tasks (3c). `follow --repair-return-route` follows from 3c.
3. **Confirm built:** connections listed, ended and dated in Settings (3d); `contact-status` and named
   windows (D848).
4. **Owed live, read only:** one real `follow --json` answer; `--return-host` from the person's
   window.
5. **Outside Bridge:** `agents draft` as a todo for the identity notes.

## Summary

nmem 0.10.130 changed no Bridge help page from 0.10.129 (33 pages byte-identical); its news is
`agents draft` and `--from-draft`, and a `repair` flag. Ducter already uses `follow` (for a resting
task's question), `connections list/revoke` (Settings), `contact-status` and named windows. The one
gap worth building is that S3 tells the person an agent hasn't answered from the inbox alone; the
fix is one `follow` on each original the line names, right before it is said. `follow --wait` and
`--return-host` are declined for the home and for tasks: the first holds the check open for no
moment it serves, the second would bring back the second reader D494 and D555 removed.
