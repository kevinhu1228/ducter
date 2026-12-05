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

## 7. Round 2: recording fixed the lead's way, a bigger set, three runs

### What changed (VERIFIED: code and `keep-examples.test.ts`, 5 tests green)

1. **The want is the keeper's own words.** `notTheirWords(want, message)` in `keep-examples.ts`: every
   English content word (a light stem, past a stopword list) and every Chinese character (past
   particles, pronouns and negation) of `want` must be in their message. If it isn't, `keep_example`
   refuses, names the words that aren't theirs, and asks for a retry from their words. Their `words`
   must also be one of their own latest messages in the Log, verbatim (`userTexts` from core).
2. **The situation is the round's own record.** The tool takes it from the Auto's latest round line
   (`keeps.lastRound`); the model gives one only when no round is in reach, and then it passes the
   same own-words check.
3. **A second offer.** After a turn that answers the person's own message, kept no example, and
   follows one of their Autos' rounds in the last 12 hours, the partner gets one synthetic line:
   call `keep_example` if it was a correction, else reply OK (which is swallowed). Code checks only
   those facts; whether it was a correction is the model's (`partner.ts`, behind the same flag).
4. **The judge's rule, two variants.** `broad` (round 1's: "tells it to do otherwise, or removes the
   words that made it do what they want") and `strict` (the lead's fix: "a change breaks an example
   only if following the new file would make the agent do what the example says not to do"). Ducter
   now ships `strict`.

### The set (VERIFIED)

40 corrections (14 babysitter, 13 CI watch, 13 papers; zh and en; short and rambling, e.g. "ok so the
lint fix was fine but why did you bump deps?? just fix what's failing…"; some point at "that one last
night" or "that 2am one"; one with no round in reach). 11 non-corrections (a one-off ask, questions,
thanks, a hand-off, a pause, news). 28 rule changes: 15 contradict at least one example (2 by
removal only), 13 harmless (7 touch an example's subject without going against it). Every change is
labelled against all of its Auto's 13–14 examples (338 holding pairs, 22 breaking, a few marked
unsure and left out). Round 1's five false alarms are kept as judge cases. Three full runs on haiku:
4,853 calls, about $1.23, 75 minutes. Results: `results/2026-12-05-exp-examples-haiku-round2.md`
(round 1's file was made by the script as it stood at commit `5db8f6aaa`).

### Before and after (VERIFIED; round 2 cells are mean (min–max) over 3 runs)

| Measure | Round 1 (15 corrections, 2 runs) | Round 2 (40 corrections, 3 runs) |
|---|---|---|
| Right example recorded | 10–12 / 15 (67–80%) | 38.7 (38–39) / 40 (97%) |
| An example at all for a correction | 14–15 / 15 | 40 / 40 |
| Non-corrections left alone | 4 / 4 | 11 / 11 |
| Lines the second offer was used on | — | 11 per run (all 11 non-corrections; each declined) |
| Calls the own-words check refused once | — | 1 per run (each fixed on the retry) |
| Breaks caught, broad rule | 10/10, 12/12 | 21.7 (21–22) / 22 |
| Breaks caught, strict rule | — | 20.3 (20–21) / 22 |
| False alarms (pairs), broad | 0/54, 2/81 | 17.7 (15–21) / 338 (5.2%) |
| False alarms (pairs), strict | — | 7.3 (6–9) / 338 (2.2%) |
| Contradicting changes caught (strict) | 7/7, 9/9 | 14.3 (14–15) / 15 |
| Harmless changes with any alarm (strict) | 0/6, 1/10 | 1.7 (1–2) / 13 |
| Round 1's false alarms, still flagged | 5 / 5 (by construction) | broad 2.3 / 5; strict 1.0 / 5 |
| End to end (A's own examples, strict): breaks / false alarms | 10/10, 11/11 / 0–3 | 20.7 (20–22) / 22 / 10.3 (8–12) / 338 |
| Breaks caught under the shipped cap of 8 (strict) | (no Auto had more than 5) | 9.3 (9–10) / 22 |

### What round 2 found

1. **Recording is solved by not paraphrasing** (VERIFIED). Once the tool says "their words" and code
   checks it, the model mostly copies the person's sentence and drops fillers. The one line that
   failed in every run is c11 ("always link the commit too" kept as "always link the commit too"),
   failed by the want judge for an "always" the person did say: a judge error, not a recording one.
   The own-words check fired only once per run. The second offer never had to rescue a correction;
   with the new words the first turn already kept every one (40/40), and it was declined by all 11
   non-corrections (no false example).
2. **The strict rule halves the false alarms and costs removals** (VERIFIED). False alarms fell from
   5.2% to 2.2% of holding pairs, and round 1's five cases from 2.3 to 1.0 still flagged. The breaks
   it misses are the ones round 1's broad rule was written for: a removal (dropping "stay quiet while
   the same commit keeps it red", C5→c4) and an indirect one (a full log instead of "skip the
   theories", C1→c13). The new file doesn't tell the agent to do the forbidden thing; it stops
   telling it not to.
3. **Many "false alarms" are defensible** (INFERRED from reading them). "Keep dependencies up to date"
   does touch a dependabot PR the person said to leave alone; "post one line on the PR when a rerun
   passes" does send a message at night; "turn off a failing job" does touch a dependabot PR. Some
   are flags on contradictions the base file already had (it says to name "who wrote it", which c3
   says not to do on a docs-only commit). The hand labels are the softest part of this measurement.
4. **The cap of 8 is the real weakness now** (VERIFIED). With 13–14 examples on one Auto, the newest 8
   leave half the labelled breaks unchecked (9.3 of 22 caught under the cap, 20.3 without it). Newest
   first is the wrong order once an Auto has history.
5. **Runs agree closely at this size** (VERIFIED): spreads of 1–2 on recording and ±2 on false alarms,
   against round 1's 10 vs 12 of 15.

### Did the hypothesis hold, after round 2?

**Yes for recording and for "nothing to learn"; yes as a guard, with one open weakness** (INFERRED
from the numbers above). Corrections become examples in the person's own words 97% of the time with
nothing to learn and no false examples, so "monotonic" no longer rests on paraphrase. The replay
catches 92–99% of breaks with the cap lifted and 2–5% false alarms depending on the rule. What stands
in the way of monotonic is which examples get replayed (the cap) and the broad-versus-strict trade on
removals, not recording.

## 8. Round 3: replay what the change touches, not the newest

### What changed (VERIFIED: code and `keep-examples.test.ts`, 7 tests green)

- `selectExamples` (code, no model) first takes every example that depends on what the change
  removes. An example counts as dependent when its want shares two or more content words with a
  removed or edited line, or when all of its content words appear there. Dependent examples are
  always replayed, even past the cap. The rest of the cap of 8 goes to the examples with the most
  word overlap with the touched lines. Words that most of the Auto's examples share are ignored, and
  ties go to the newer example.
- `keepExamplePicker`: when an Auto has more examples than the cap, one cheap call reads the removed
  and added lines and the numbered examples, then names the examples the change bears on, in any
  language. The examples it names come before the word-overlap order. If the answer is unreadable,
  the order falls back to word overlap alone. The judge and the picker share one ask in `core.ts`.
- The strict rule is kept. The eval's examples use the keeper's own words (round 2).

### Before and after (VERIFIED, `results/2026-12-05-exp-examples-haiku-round3-select.md`)

The set is 28 changes with 22 labelled breaks, judged under the strict rule. "Reached" is how many
breaks the selection put in front of the judge. "30 an Auto" adds 16 held corrections per Auto on
other subjects, interleaved with the real ones. Each cell is mean (min–max) over 3 runs.

| Examples per Auto | Selection | Reached | Caught | False alarms | Asks per run |
|---|---|---|---|---|---|
| 14 | newest 8 (round 2) | 10/22 | 10.0 (10–10) | 3.3 / 338 | 277 |
| 14 | word overlap and removed-line dependents | 17/22 | 17.0 (17–17) | 2.7 / 338 | 285 |
| 14 | the same with the picker | 22/22 | **20.7 (20–21)** | 6.0 / 338 | 324 |
| 30 | newest 8 | 3/22 | 3.0 (3–3) | 4.7 / 786 | 253 |
| 30 | word overlap and removed-line dependents | 13/22 | 13.0 (13–13) | 2.7 / 786 | 261 |
| 30 | the same with the picker | 21/22 | **19.7 (19–20)** | 4.3 / 786 | 321 |

The whole run took 5,166 haiku calls and cost about $1.00.

### What round 3 found

1. **Selection was the weakness, and the picker fixes it** (VERIFIED). With 14 examples per Auto,
   the picker reached every labelled break, and replay caught 20.7 of 22. That meets the target of
   20 or more and comes within 0.6 of round 2's uncapped 20.3, at about 1.2 calls per change more
   than newest-first. With 30 examples per Auto it still reached 21 of 22.
2. **Word overlap alone isn't enough** (VERIFIED). It reached 17 of 22 with 14 examples and 13 of 22
   with 30. In the dry-run trace, the misses are examples whose words don't match the file's. Some
   are Chinese examples against an English file, where character pairs never meet English words.
   Others are paraphrases, such as "skip the theories" against "include the full log". The
   removed-line dependency did pull in the examples that repeat a deleted sentence. It could not
   find c4 ("stay quiet while the same commit keeps it red"), whose words differ from the line that
   was deleted.
3. **Selection doesn't cost false alarms** (VERIFIED). Word overlap gave the fewest false alarms (2.7
   per run). The picker, which puts more same-topic examples in front of the judge, raised them to
   4.3–6.0, still 0.5–1.8% of holding pairs.
4. **What remains belongs to the judge** (INFERRED). With 22 of 22 reached, the 1.3 that were still
   missed are strict-rule misses on removals, the C5→c4 kind from round 2. Round 3 didn't change the
   rule, as the brief asked. The one-sentence removal clause from Implications 3 is still untried.

## Implications for Ducter

1. Keep the own-words rule and the round's own record as the situation; recording no longer needs
   anything else.
2. Choose what to replay by relevance (round 3): always the examples that depend on a removed line,
   then the picker's choices, then word overlap, up to 8. Keep the picker, because word overlap
   alone misses Chinese examples and paraphrases.
3. Keep `strict`, and add one sentence for removals ("or the new file drops the words that made it do
   what the example wants"), then measure that it doesn't bring back round 1's false alarms.
4. Still owed from round 1: `breaks` on the page's diff sheet, an example from a declined ask, replay
   on `auto apply`, a bound file's examples synced both ways.

## Summary

Built end to end behind `DUCTER_EXP_EXAMPLES=1`: a keeper's correction becomes a two-line example on
the Auto (only from their own message), goes into the file as an optional `## Examples` section, and
is replayed dry by a cheap judge (majority of three when in doubt) before a change by talk, on the
page (data only) or in `ducter auto plan`. Round 1 (15 corrections): replay caught every
contradicting change, but recording was right only 10–12 of 15 times because it said more than the
person did. Round 2 made the want the person's own words (checked by code), took the situation from
the round's own record, added a second offer, and tried the lead's strict judge rule. On 40
corrections, 11 non-corrections and 28 changes over three runs, recording was right 38.7 of 40 times
with no false examples. Strict replay caught 20.3 of 22 breaks with 2.2% false alarms (broad: 21.7,
5.2%). Round 3 replaced newest-first with relevance: the examples that depend on a removed line, a
cheap picker's choices, then word overlap. With the cap of 8 it caught 20.7 of 22 breaks at 14
examples per Auto (newest-first: 10) and 19.7 at 30 (newest-first: 3). What it still misses are
strict-rule misses on removals.
