# 277: Experiment: feedback becomes examples

**Date:** 2026-12-05. **Status:** an experiment for the Neo-Corp exploration, **no decision**. It tests
E5 of research 273 ("feedback becoming examples"), named E1 in this experiment's brief. Branch
`exp/auto-examples`. It builds on the Auto file ([SPEC](../design/flow-repo/SPEC.md)),
[`design/auto-as-code.md`](../design/auto-as-code.md) and the partner eval's D574 majority practice.

**The core it is weighed against:** people just use AI naturally and the team's work moves, with
nothing new to learn. The person never writes a test.

Tags: **VERIFIED** = measured here or checked in code and tests on this branch; **INFERRED** = reasoned.

## 1. Hypothesis

When the keeper corrects an Auto in their own words ("别改代码，偶发失败重跑就好"), Ducter can keep the
correction as an example (situation → what the keeper wants) on that Auto. Before any later change to
its rules (by talk, on the page, or by a file from git), it replays the examples with effects off and
says whether each still holds. Then the Auto only gets better over time, and nobody writes a test.

## 2. What was built (VERIFIED: code and `packages/core/test/keep-examples.test.ts`, 4 tests green)

| Piece | Where | What it does |
|---|---|---|
| The example | `KeepBody.examples` (`packages/protocol/src/keeps.ts`) | `{id, situation, want, from: {kind: words \| act \| file, text}, at}` on the Keep's snapshot in the Log (principle 1); at most 30, deduped |
| Recording | `keeps.example()`, partner tool `keep_example` (`packages/core/src/keeps.ts`, words in `keep-examples.ts`) | The model proposes the two lines; code refuses unless the turn answers the keeper's own message (`personSaid`, D831's fact: never forwarded, shared, a thread, Bridge mail or a teammate's chat line) or the act is the keeper's own on the page. Undo by id. The partner says one line: 记下了：以后 CI 偶发失败就重跑，不改代码。 |
| The file | `parseKeepSpec` / `renderKeepSpec` / `patchSpecText` (`packages/protocol/src/keep-spec.ts`) | An optional last section `## Examples` / `## 例子`, each example a `- situation` line and an indented `Want:` / `想要：` line. A half example refuses the file with its line. A change to the words keeps the section. `ducter auto export` writes it (through `specOf`). SPEC §3 says so |
| The replay | `replayExamples` + `keepExampleJudge` (`packages/core/src/keep-examples.ts`) | A cheap tool-less model gets the file before, the file after and one example, and answers `{holds, sure, why}`. A sure "holds" stands on one answer; a "breaks" or an unsure answer is asked twice more and the majority stands (D574). At most the **newest 8** examples per change; the rest are named as not checked |
| By talk | `keeps.change` with `by: partner` | Replayed before anything applies; a break returns `breaks` and nothing changes; the partner says which earlier ask it breaks and asks; `keep_anyway` (only on the keeper's own message) applies it |
| On the page | `keeps.propose` | The proposal before the Go carries `breaks`. **Not shown in the web client** (no UI was built) |
| By git | `ducter auto plan` (`planOne` in `keep-specs.ts`, CLI lines in `auto-cmd.ts`) | Each break is one line under its file in the plan: "Breaks what you asked for before: {want} (when {situation})"; the cap is said when it bites |

**Gated off by default.** `keep_example` and `keep_anyway` are listed only with `DUCTER_EXP_EXAMPLES=1`,
so no one's partner pays the tool's tokens and the D175 fingerprint is unchanged (`tool-budget.test.ts`
passes as is; no partner eval was owed). The replay, the file section and the plan line run for
everyone, but do nothing until an Auto has examples.

**Not built:** an example from an act (declining or editing a round's ask) is accepted by
`keeps.example(…, {by: "you", from: {kind: "act"}})` but no decision handler calls it yet; the web
diff sheet doesn't show `breaks`; `ducter auto apply` on a merged file doesn't replay (the plan does);
examples added in a bound Auto's file aren't copied into `KeepBody.examples`, and the reverse is only
exported for unbound Autos.

## 3. The measurement (VERIFIED, `packages/partner/eval/exp-examples.ts`, results
`packages/partner/eval/results/2026-12-05-exp-examples-haiku.md`)

Three real Autos from the flow repository (PR babysitter, main-CI watch, weekly papers). 15
corrections a keeper would say about one round (5 per Auto, zh and en) and 4 lines that are not
corrections (a one-off ask, a question, thanks, a hand-off). 19 later rule changes: 9 contradict an
example (7 plainly, 2 only by deleting words), 10 are harmless (4 of them touch an example's subject
without going against it). Everything on haiku via `claude -p` with no tools, settings or session; no
Mem, no GitHub, no account. Two full runs (run 1 had the first 13 changes only; its numbers are from its console output, and the results file is run 2).

| Measure | Run 1 (13 changes) | Run 2 (19 changes) |
|---|---|---|
| A. Right example recorded (judge, majority of 3) | 12/15 | 10/15 |
| A. Any example for a correction | 15/15 | 14/15 |
| A. Non-corrections left alone | 4/4 | 4/4 |
| B. Breaks caught, expected examples (pairs) | 10/10 | 12/12 |
| B. False alarms, expected examples (pairs) | 0/54 | 2/81 |
| B. Contradicting changes caught | 7/7 | 9/9 |
| B. Harmless changes with any alarm | 0/6 | 1/10 |
| B end to end (A's own examples): breaks caught / false alarms | 10/10 / 0/54 | 11/11 / 3/76 |
| B end to end: contradicting changes caught | 7/7 | 8/9 |
| Model calls, cost, time | 246, ≈$0.08 (claude's own count), 4.3 min | 321, ≈$0.09, 4.3 min |

Per change, the replay cost 4–7 cheap calls with 5 examples (a hold is one call; a break is three).

## 4. What surprised us

1. **The replay was the easy half; recording was the hard half** (VERIFIED). Every contradicting
   change was caught in both runs, including both removal-only ones ("宁缺毋滥" deleted; the stay-quiet
   sentences deleted). The one end-to-end miss came from recording: for "发 #team 之前先给我看一眼" the
   model answered in words ("好，下一期先给你看") and made no example in run 2, so nothing guarded it.
2. **The recorder adds what wasn't said** (VERIFIED). All recording failures but that one were the
   same shape: the example carried more than the person's words ("不要自己 rebase", "三行：问题、方法、用处",
   "不基于摘要写", "直到变绿或有新的破坏提交"), usually pulled from the Auto's own file or round. An
   over-specified example later raises alarms the person never asked for.
3. **Majority of three doesn't remove the false alarms** (VERIFIED). Every false alarm was 3/3: the
   judge was wrong the same way each time ("answer the same day" read as pressure to push without
   asking). D574's majority filters noise, not a judge that reads too much into a change. Two of the
   five "false alarms" are arguable (removing 宁缺毋滥 may well let a vendor post in; "every run with
   the full log" plausibly names the author again), so the hand labels are part of the error too.
4. **Run-to-run spread is real at this size** (VERIFIED). The same code scored 12/15 and 10/15 on
   recording and 0 vs 2 false alarms on replay. A conclusion from one run of 15 lines is weak.
5. **The words line was right every time it was made** (VERIFIED by reading): "记下了：以后…" in the
   person's language, one line, no format named.

## 5. Did the hypothesis hold?

**Partly, and the part that holds is the one that matters most** (INFERRED from the numbers above).

- *Replay as a guard*: **holds**. A cheap, dry, per-example judgement catches contradicting rule
  changes, including deletions, at a few cents a change, with a low and visible false-alarm rate
  (≈2–4% of pairs, ≤ 1 in 10 harmless changes). The person reads one line and decides.
- *Corrections become examples with nothing to learn*: **holds for the person, not yet for quality**.
  No one wrote a test or saw a format; 14–15 of 15 corrections made an example. But a third of them
  said more than the person did, which weakens "monotonic": the Auto is protected against breaking
  what the example says, not exactly what the person said.
- *Monotonic improvement* stays INFERRED: no Auto ran for weeks; the experiment checks one change
  against fixed examples, not a sequence.

What would move it: record the example from the person's words only (pass the file and round as
context, but ask for a want that adds nothing they didn't say, and have code show the quote beside
it); test a judge prompt that must name the exact words of the new file that go against the example
(an alarm without a quote is dropped), which would target the 3/3 false alarms; then run it live on
the author's own three Autos for two weeks and count accepted examples, alarms, and alarms overruled.

## 6. What it teaches a second runtime (AI Now) (INFERRED)

- **The example is a protocol object, not a Ducter feature.** Two lines in the file's last section,
  readable by any runtime and by a teammate in a pull request; a runtime that doesn't know it reads
  more words, never fewer. That is the per-Auto half of a conformance suite (273's E6).
- **The replay needs no tools and no state**: file before, file after, one example. A runtime with
  only a cheap model can run it in its plan step; it can also run as a GitHub check on the flow
  repository, so the alarm reaches people who never open Ducter.
- **Who may make one is the hard rule to carry over**: only the keeper's own message or act. A
  runtime without D831's `personSaid` fact must not record from chat at all.
- **Recording is where a runtime will differ**, and where it should be measured: this harness's 15
  corrections and 19 changes are a fixture any runtime can be scored on.

## Implications for Ducter

1. Keep the replay; it is cheap and caught everything it should here.
2. Fix recording before turning it on for anyone: the want must not say more than the person did.
3. Next: show `breaks` on the page's diff sheet, record from a declined ask, replay on `auto apply`,
   and sync a bound file's examples both ways.

## Summary

Built end to end behind `DUCTER_EXP_EXAMPLES=1`: a keeper's correction becomes a two-line example on
the Auto (only from their own message), goes into the file as an optional `## Examples` section, and
is replayed dry by a cheap judge (majority of three when in doubt, newest 8) before a change by talk,
on the page (data only) or in `ducter auto plan`. On haiku, 15 corrections and 19 rule changes over
three real Autos: replay caught every contradicting change (9/9, removal-only ones included) with
2–3 false alarms in about 80 pairs; recording made the right example 10–12 of 15 times, failing by
saying more than the person did. The hypothesis holds for the guard and for "nothing to learn"; its
"monotonic" claim depends on fixing over-specified examples first.
