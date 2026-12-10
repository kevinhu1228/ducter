# 301 · Bridge `contact-status --watch` and the grouped contacts shape, nmem 0.10.131 (2026-12-09)

Read-only live reads against the real Mem Cloud: the `--watch` read D913 left owed, and D444/D433/D555's shapes. Nothing was sent,
opened or acknowledged; no message body was kept. Run on hel (the home with Bridge connections) and on the
author's Mac (no Bridge connection of Ducter's), nmem 0.10.131.

## 1 · `bridge contact-status`, one-shot and `--watch` (VERIFIED)

D913 recorded that Cloud answers the one-shot read again (2026-12-08). Re-read on 2026-12-09: on hel, the `contact_status_args` returned by `bridge contacts` for the `ducter-helper-mem-release` identity
exited 0 with one JSON line:

```
{"backend":"cloud","coverage":"selected_space_only","event":"contact_snapshot","space_id":"default","mailbox_state":"available"}
```

(`contact` omitted.) `partner/src/bridge.ts` `contactStatus` reads the first JSON line's `mailbox_state` and
maps `available` to "receives": the shape it reads is the real one.

`--watch` (help: "Emit an initial JSON line and changes while monitoring the same contact"), the same argv plus
`--watch`, run 65 s and then terminated: exactly one line, the same `contact_snapshot` as above; no change line
in that minute (nothing was written to that mailbox); nothing on stderr; it never exits by itself. So a watcher
gets its first state at once and must be bounded or kept as a long-lived child; what a change line looks like
is still unseen (it needs a mailbox to change state, e.g. a helper stopped or revoked).

## 2 · `bridge contacts` (grouped), real shape (VERIFIED)

Top level: `backend`, `coverage` (`authorized_spaces`), `contacts[]`, `cards[]`, `spaces[]`
(`space{id,label,kind}`, `status`, `error_code`, `retry_args`), `coverage_scope`, `space_batch{offset,count,total,limit}`,
`spaces_cursor`, `spaces_next_args`, `spaces_truncated`, `next`, `native_directory`, `workspace_windows`.

Each `contacts[]` entry: `contact`, `member`, `member_id`, `agent`, `agent_id`, `description`, `spaces[]`,
`mailbox_available` (top level, what D444 reads), and new beside it **`mailbox_status_by_space[]`**: per Space
`space{id,label,kind}`, `mailbox_available`, **`contact_status_args`** (the literal argv for a `contact-status`
read in that Space). Each `cards[]` entry carries `identity_contact`, `send_args_prefix` (null when the mailbox
is unavailable) and `contact_status_args`.

On the author's account 8 identities matched "Ducter": the home and four helpers (`ducter`,
`ducter-helper-*`) available in every Space; three older partner identities (`ducter-p2..p4`) unavailable in
every Space (no mailbox now: correctly skipped by `bridge.ts`'s `mailbox_available === false`).

`native_directory` answered `lookup_unavailable` with upstream 403 `cloud_session_registration_unavailable`
(retryable false, outcome unknown) for the Mac's Claude Code session: that session's native registration is
gone; it does not affect identity contacts.

## 3 · `ducter check run mem-shapes` on hel (VERIFIED)

contacts pass; `m search` pass; outbox read receipts pass (per message, none per op); inbox Spaces pass;
`connections list --include-activity` not-yet (`last_seen_at_ms` present but null); `resources get` and a
message's `KnowledgeReference`s skipped (they need a link and a message opened by the person).

## Implications for Ducter

- The `--watch` todo's owed read is done: first line at once, the one-shot's shape, silent without a change.
  Building it means one long-lived child per watched contact (or a bounded read per look), and a change line's
  shape stays INFERRED until a mailbox actually changes under a watch.
- Ducter could use `contact_status_args` as returned instead of building `contact-status <contact>` itself
  (the CLI's own argv carries the resolved Space); small, not urgent.
- `last_seen_at_ms` is still null on Mem's side: D433's last-seen line stays hidden, as built.

## Summary

At nmem 0.10.131 `bridge contact-status --watch` prints the one-shot's `contact_snapshot` line at once, then
nothing for a minute without a change, and never exits by itself; the one-shot still answers
(`mailbox_state: available`). The grouped `bridge contacts` shape matches what Ducter reads
and adds per-Space mailbox status with ready-made `contact_status_args`. mem-shapes on hel passes everything it
can check read-only; Mem's last-seen time is still null.
