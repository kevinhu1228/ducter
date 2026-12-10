# 310: Outward effects: what Ducter reads back before it says "done"

**Question.** On 2026-12-10, a marked Codex task on haswell (e3hcw6by, seen in hel's Log, read only)
asked `pr_open`. The person pressed Go twice. Each time, Ducter only pushed the branch, then logged
**Ducter opened this task's draft PR … ducter/task-e3hcw6by** and told the task "Done on the
user's Go". The task saw that no PR existed, asked again and ended failed. The author opened
nowledge-co/mem#13279 by hand. The narrow fix is D968 (#656). This note asks the wider question:
which of Ducter's outward actions say they happened without reading the outcome back from the
outside system?

**Method.** Every place in `packages/*/src` that logs an outward effect as done was read on main at
a95671764 plus #656 (VERIFIED by reading the code):

- the runner's `effect: "outside"`;
- a `job_status` with `act`;
- a button's `noteUserAction`;
- `source_write`;
- `connection_call` writes;
- `bridge_msg` out;
- `phone_call`;
- the decisions that `did.ts` turns into Done for you items.

For each one, the table records what it reads back, what it logs and what the task or partner hears.

## The table

"Before" is main at a95671764. "Now" is this change (D-PENDING-READBACK).

| # | Action | Path | Reads back (before → now) | Logs | The task / partner hears |
|---|---|---|---|---|---|
| 1 | Open a PR on the person's Go (a marked task, D780) | core `takeStep` → runner `openPr` (`openDraftPr`), or the clone path (`pushFromClone`); the worker runs the same functions | **Before:** nothing. With a clone named, the task's own branch fell to a plain push, and `ref` = the branch name was taken for the PR (the bug). gh's stdout was used as the "URL" when it held no link. **Now:** a `…/pull/<n>` link from gh, or the open PR for that head (`gh pr view`) | `job_status` done `act: open_pr` only with the link. After every way failed: `job_status` **failed**, with what was tried | Done with the link; or that it is Ducter's to mend, what was tried, and that the Go still stands |
| 2 | Push a branch on the Go | runner `pushBranch` → `pushForMove` / `pushFromClone` (no PR) | **Before:** git's exit code only. **Now:** `ls-remote` shows the remote holding the task's commit (`sha`) | Runner `effect: "outside"` with `readBack: sha`; otherwise `failed` | As row 1 |
| 3 | Open a PR under the person's standing go (D596) | core `open_pr` → `openDraftPr` ready | **Before:** `ok && ref`, where the ref could be gh's words. **Now:** `prLink` | `job_status` done `by: "rule"` | The tool's ok, or its error |
| 4 | Merge by button | runner `merge` → `mergeTaskBranch` (local merge into the base) | The merge commit from `rev-parse` (unchanged: a commit git gave back) | `job_status` `act: merge` from the user, now only with the commit | `action_result` |
| 5 | Open a PR by button | ws `open_pr` → runner `openPr` | As row 1 | `job_status` `act: open_pr` from the user, now only with the link | `action_result` |
| 6 | Comment on an issue, post a PR review (to-do sources, the pile's standing review D359/D596) | `task-sources/github.ts` `write` | **Before:** `{ ok: true }` without a link whenever GitHub's answer didn't parse. **Now:** the answer's `html_url`, or it failed | `source_write` done with `link` | The pile's and the partner's lines read `source_write` |
| 7 | Close an issue | same | **Before:** gh's exit code. **Now:** the answer's `state: "closed"` (and its link) | `source_write` done | same |
| 8 | Tick a line in Obsidian | `task-sources/obsidian.ts` | Reads the line back after the write (unchanged) | `source_write` done | same |
| 9 | Connection writes: mail sent, a calendar change, a message, D774's done-without-asking, D832's send in the person's own words | `connections.ts` `record` | The service's own answer to the call: done only on a non-error result, with its summary and the link when it gave one (unchanged; INFERRED adequate: the service accepted it) | `connection_call` done or failed | The partner reads `connection_call` (render.ts) |
| 10 | Chat-app posts (Telegram, Slack, Feishu, DingTalk, WeCom, WeChat) | `channels/*` `send` through the outbox | The service's message id (Telegram `message_id`, Slack `ts`) (unchanged) | Not a Done for you item; the hub keeps the id for edits | — |
| 11 | A message to another agent (Bridge) | `bridge_msg` out | nmem's states; `unknown`/`unconfirmed` are shown as **没确认送到 / Not confirmed** (unchanged) | `bridge_msg` | The partner reads the state |
| 12 | A phone call | `phone_call` | The provider's snapshot; **没人接 / No answer** and **结果不确定 / Outcome unclear** (unchanged) | `phone_call` | The partner reads it |
| 13 | A step the task itself takes on a Go Ducter gave for the person (D499: a CI rerun, a PR comment, an issue comment, a branch push) | the task's own `gh`/`git` | **Before:** Done for you listed it, at the moment of the Go, as if done. **Now:** it is listed with **结果不确定 / Outcome unclear** until the task reports done after the Go (Ducter itself reads nothing back; reading the comment or rerun back is owed, `todo.md`) | `decision` + `decision_resolved` `by: "said"` | — |
| 14 | A tap on a phone or computer after its Go; a payment with a saved card after Pay | the task, in the app or the page | As row 13 | `decision` + Go | — |
| 15 | Done for you's merges and PRs | `did.ts` `job_status` | **Before:** any `act` done, so #1's branch name was listed as a PR. **Now:** only a ref that `readBack` accepts (a link or a commit) | — | — |

**Claimed without read-back before this change:** rows 1, 2, 3, 6, 7, 13, 14 and 15. Each is fixed
as described.

**Already read back:** rows 4, 8, 9, 10, 11 and 12.

## What made the bug a two-Go failure (VERIFIED from the code at a95671764)

- **The claim.** `takeStep` treated any ok result with a `ref` as an opened PR. Nothing upstream
  promised that `ref` was a PR: `ActionResult.ref` means "merge commit or PR URL", and a push puts
  the branch there.
- **The only way out was the person.** When a Go'd step didn't go, the task heard "It didn't go out
  … fix it and ask again". It could only ask again, which put a second card in front of the person
  for the same approved action. D780's floor (no default, no standing go on a marked card) is right
  for the first ask. It is wrong for an ask the person already answered, when the failure was Ducter's.
- **No repair rung.** D473's ladder covers start, stall and finish. It had no class for "Ducter's own
  outward step after a Go".

## Implications for Ducter

1. **The invariant (code, deny by default).** An outward effect is logged done, told to a task as
   done, or listed in Done for you only with a ref read back from outside: a link, an id, or the
   commit the remote holds. The helpers are protocol `readBack` and `prLink`. The guard is
   `core/test/read-back-guard.test.ts`: every source line that logs one is listed with its read-back,
   and a new one fails the test until it is added.
2. **Repair before asking.** A Go'd push or PR that didn't go is retried once on the same way, then
   tried the other way (the task's own branch ↔ the clone its question named). Only then is it a
   failure. The task hears that it is Ducter's to mend and what was tried, and the partner sees one
   `job_status` failed line.
3. **The Go stands** for the same step and target (the task's branch, or the same clone) for 24 h.
   A task that asks again after fixing the cause is taken on that Go with no new card, once. A
   second failure is reported blocked, never asked again. The yes rule holds: the action and target
   are the ones the person approved, and nothing wider.
4. **Owed:**
   - read back what a task did on a Go it was given (row 13: the comment's link, the rerun's run id),
     so those items can drop "Outcome unclear";
   - a Go'd branch push as its own Done for you item;
   - the effect-repair rungs as `mend` events, so `ducter repairs` counts them (they need client
     words);
   - keeping the standing Go across a restart.

**Summary.** Seven of fifteen outward paths could say "done" without the outside system's word. The
e3hcw6by bug was the sharpest case. Each now reads back a link, an id or a commit, or says plainly
that it didn't go. A guard test keeps new paths honest. A failed Go'd step is mended by Ducter
before anyone is asked again, and the person's Go is never spent twice.
