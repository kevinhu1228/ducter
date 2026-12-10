# 304 · Mem release, the first live run of an Auto end to end (2026-12-08 → 12-09)

The author asked `mem-release` (an Auto in `nowledge-co/flow`, run by Ducter on the author's Mac with
Codex) to cut Nowledge Mem 0.10.133 from Slack #release: plan, an approver's ok, rc, verification, a
second ok, GA. It got there, but every stretch needed the author inside Ducter. This lists each thing
that was unreasonable, the layer it belongs to, and where it stands. Sources: hel's Log (task
`zeyjhe9z` and `eif34ff8`), the #release thread, the PRs named. All VERIFIED from those unless said.

## Ducter (the runtime)

| # | What happened | Fix | State |
|---|---|---|---|
| 1 | The relay refused calls the Auto needed, one 403 at a time (`team whoami`, the records folder, `artifacts download`, the folder check before a version) | relay fixes (D927, D932, #596, the check's headers); D938: a computer with its own Mem keeps it | merged, 0.1.200–0.1.201 |
| 2 | The task's questions reached only the owner's Ducter; colleagues in the thread saw nothing | D939 B: questions go to the thread too | merged (#601), ships 0.1.202 |
| 3 | Siwei in Slack was the owner, yet was asked in Ducter as if a colleague | D939 G: the owner's linked chat account is the owner | merged (#601) |
| 4 | A run stopped (a gate, a hold) and the thread heard nothing | D939 E: a stop is said in the thread once per reason | merged (#606) |
| 5 | The partner opened a second task (Antigravity, the author's personal repo) to tag; the run ended itself | D939 D: no second task for an Auto's run | PR #607 |
| 6 | Every push and tag needed the owner's Go in Ducter; the Go then failed ("no branch of its own": a fresh clone in scratch); no tool could make a tag | D939 A: the Auto file pre-authorizes refs (`ducter: push`); the push-for-the-task path for a clone in scratch | A: PR #605; the scratch-clone push: owed |
| 7 | The approver had to paste the plan's link for the task to know which message an ok was on | #598: a reaction on the Auto's own post says so | 0.1.201 |
| 8 | The partner kept saying 「在等一个没留名字的 agent 回话」 at the bottom of the conversation | #599: an Auto's thread words are never chased as Bridge mail | merged, ships 0.1.202 |
| 9 | The forwarded follow-up showed its raw JSON in the conversation | fold the envelope behind the one line | owed (UI, shots) |
| 10 | A task read `~/.ducter/ducter.db` with sqlite to find its own sent message | the `~/.ducter` boundary (brief + harness deny where it can) and a "what I sent" tool | owed |
| 11 | The Prow MCP never mounted: Ducter.app has no login-shell environment, so `STI_MCP_API_KEY` was missing | D940: the login shell's environment for harnesses | PR #604; open call: pass a secret-shaped variable to an untrusted task only when the person's harness config names it |
| 12 | The Ready check found one missing thing per round (five rounds, ~5 minutes each) | D942: one round finds everything, `after` for dependent needs | merged (#603) |
| 13 | The Mac app didn't refresh the Ready check after 再查一次 | refresh on the frame | owed |
| 14 | The wording of a one-off Go card ("continue verification") held GA after the policy's second ok | a card's words never narrow the file's yes rule; a narrowing is said in the thread | D939 H, built |
| 15 | Words relayed through `ducter say` were quoted as the owner's own when a standing go answered a card | relayed words are marked and never match a standing go | D943, built |
| 16 | A task Ducter opened for the Auto used the author's personal working copy | an Auto's repository work is always a fresh clone | owed (with D) |
| 17 | The Auto page lists a task's own waits as Autos; cards say `waiting`, `state: OPEN` | the page lists Autos only; a task's wait lives on its card | owed (UI) |
| 18 | No way to start an Auto from the Auto page | 「+ 新 Auto」 opening 「/新 Auto」 | owed (UI) |
| 19 | The ledger write was refused (403) and the run kept a local `releases.csv` | after D938 the shared ledger should take it; write the 0.10.133 rows back | owed (this run) |

## The Auto standard (neo-corp `auto/1`)

| # | What | State |
|---|---|---|
| S1 | A suggestion made in the thread was applied once and would be forgotten | "A suggestion becomes a proposal" added to neo-corp PR #5 (awaiting publish) |
| S2 | Who listens, how a change takes effect (attention, the owner's yes) | neo-corp PR #5 (awaiting publish) |

## This Auto (`nowledge-co/flow`: `auto/mem-release.md`, `release/policy.md`)

| # | What | State |
|---|---|---|
| F1 | Docker checks need a daemon the Mac doesn't run | flow#19: Docker verification on haswell |
| F2 | Relative paths didn't resolve from an empty working folder | flow#20: paths are in `~/flow` |
| F3 | Windows over the WAN tunnel / interactive ssh | flow#21, #22: `windows-book` on the LAN, batch form |
| F4 | All artifacts verified only after every lane | flow#23: verify each as it is ready (open) |
| F5 | A commit merged straight to main can never have an exact-SHA E2E | flow#24: a pass on a commit differing only in non-product files counts, rc and GA |
| F6 | Pushes and tags need the owner | add `ducter: push` (release/*, v* tags on mem, community, mem-releases) once A ships |
| F7 | people.md keeps names Mem already has | rows reference Mem member ids; chat handles until Mem holds them |

## Implications for Ducter

The standard held; the breakages were at the runtime's edges and all of one shape: something the run
needed was only in the owner's private Ducter (a question, a yes, a push, a stop, a scope). D939's
rule, the run lives in its thread, is the fix for the shape; B, E, G are in, A and D are in review, C
(an owner's Go said in the thread), H (a card never narrows the file) and the items marked owed above
are next. The acceptance test is a colleague asking for a release in #release and two approver oks
carrying it to GA with nobody opening Ducter.

The closure test now guards it: `packages/core/test/auto-run-closure.test.ts` walks a release-shaped
run with fakes only (a colleague's ask, the plan asked and ok'd in the thread, a stop, the owner's own
account, the push gate, the file's push, the outcome) and fails when something the run needs is only
in the owner's Ducter. What it can't assert yet is written there as `test.todo` with its D939 letter,
three of them found by writing it (VERIFIED on fakes): the door's task starts without its Auto's
`DUCTER_PUSH_ALLOW` (the env is built before the door logs its claim); after the door relays a question
or a stop, the next question, stop or done with no word in between is dropped (its own relay counts as
the task having spoken); a question the thread answers still leaves a card in the owner's Ducter.

## Summary

The first end-to-end Auto run shipped Nowledge Mem 0.10.133 but needed the owner in Ducter at every
gate. Nineteen runtime problems, two standard gaps and seven policy fixes are listed with their state:
eleven are merged or in review, the rest owed; all point to one rule, everything a run needs is in
the thread it was asked in.
