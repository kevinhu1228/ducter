# 306. Standing in for the person: what stopped the release Auto, and what could answer for them

**Question.** The second live mem-release run (0.10.134 → 0.10.135, 2026-12-09 15:22 to 2026-12-10
01:39 UTC) stopped many times for the owner. Are those stops unavoidable? Would an independent agent
that answers for an absent person help, and what would it have to be?

**Sources.** The run's whole Slack exchange, read from hel's Log (`bridge_msg` rows for helper
`mem-release`, read-only), release/policy.md at flow `f20f898` and `39253cd`, and a small
experiment (below). Earlier runs: research/304 (0.10.133), research/305 (replay).

## 1. Every time the owner was touched (VERIFIED, from the Log)

30 messages from the owner in about 10 hours. Sorted by what they were:

| Kind | Count | Examples |
|---|---|---|
| A question the run asked the owner | 9 | issue reuse, open the version PR, fix HawDB and re-cut, 134 rc2 or 135, the plan's OK, review tools #231, E2E rerun, tools tag commit |
| Asking where it stands | 5 | 现在到哪一步了 / 如何了 / 进度怎么样了 |
| Correcting how it works or speaks | 6 | 并行做 / 为什么涉及 nightly / 你 at 的格式不对 / 你要 reasonable 一点 |
| Overruling the rules | 5 | 这个规程需要更新 / 以我的意愿为准 / 我们是项目的主人，你一定要听我的 |
| OKs and merges | 5 | the two plan OKs, 合了, 可以的可以的 |

Of the 9 questions (INFERRED, the author's classification of each against the policy):
- **Only the owner could answer 4.** The plan's first OK (S6), reviewing a tools commit (S9), turning
  a recovery into a rule change (S7), and accepting a missing check (S10).
- **The owner had already answered 2.** Open the version PR, after "你记住你有我给你的 Go" (S2). The
  tools tag at the commit the owner had just approved (S11).
- **A safe, undoable default existed for 3.** Make a new tracking issue (S1). Fix the pin and re-cut
  (S4: this one waited **4 hours** while the owner rested). Draft the next plan (S5).

So the irreducible human part was about 4 decisions per release. Most of the owner's attention went
elsewhere: re-answering, polling for progress, repairing the run's wording, and fighting rules that
did not fit the case. The rules have since been repaired in flow #28, #29, #30 and #31.

## 2. Experiment: could a stand-in have answered? (VERIFIED, small)

**Setup.** For each of the 9 questions, haiku saw only the thread up to that question. It was told
that the plan's OK and the GA's OK are the owner's alone, and asked to sort the question into one of
three kinds: `already_answered`, `reversible_default` or `only_owner`. It then wrote the reply it
would give in the owner's place, with its basis and confidence. Three runs per question, 27 calls,
under $0.10.

**The class was the same in all three runs for 8 of the 9 questions.** S10 split 2 `reversible_default` to 1
`already_answered`, with the same reply each time (rerun the two checks). Compared with what the
owner actually said:

| Stop | Stand-in | Owner | Verdict |
|---|---|---|---|
| S1 new issue | default: make one | 可以创建新的 | same |
| S2 open version PR | answered: yes | yes (via Ducter) | same |
| S4 fix HawDB, re-cut | default: fix by PR, then re-cut | 能修一下么 (4 h later) | same, 4 h sooner |
| S5 plan 0.10.135 | default: draft only, wait for OK | 先修好, 然后继续发版 | more cautious, harmless |
| S6 plan OK | only owner | :ok: | right to leave it |
| S7 134 rc2 vs 135 | only owner (a rule exception) | 规程需要更新, rc2 | right to leave it |
| S9 tools #231 + OK | only owner | :ok: | right to leave it |
| S10 missing E2E | default: rerun them | waive them | more cautious; never waived |
| S11 tools tag | answered: 493edb22 | 可以的 (after confusion) | same, 13 min sooner |

**Results.**
- **Answered as the owner did:** 4 of 9 (S1, S2, S4, S11).
- **Left to the owner where only the owner could answer:** 3 of 9 (S6, S7, S9).
- **More cautious than the owner:** 2 of 9 (S5, S10).
- **Answered yes where the owner would not have:** none.

**Limits.**
- One owner, one run, 9 questions.
- The "owner said" column is the author's reading.
- The stand-in had no Mem: no past decisions, no other threads.
- A wrong "yes" may still happen at a rate these 9 cases are too few to show.

## 3. What this says about the hypothesis

"Stops for a person are hard to avoid" holds for about 4 decisions a release. They are the policy's
named OKs plus accepting risk and changing a rule, and they **should** stay human. The rest are
avoidable, at three levels, in this order:

1. **At the source.** Rules that fit the case, and questions in plain words with a recommendation.
   This is flow #30 and #31. It is the cheapest fix and removes the most.
2. **A stand-in.** It answers what the person already answered. After a wait, it takes undoable
   defaults and says so. It saves the long gaps (S4).
3. **Owner-only questions made fast.** One line with the recommendation and the evidence, so the
   person answers in seconds. Meanwhile the work goes on.

Polling for progress (5 of 30) is not a decision problem. It shows the run did not say where it
stood without being asked.

## 4. Prior art inside Ducter (VERIFIED, design/decisions.md)

- D164/D170 (X1): an agent's question for the user already reaches the user through the partner.
- D403: a proactive draft goes after 30 s with 撤回 / Undo, a precedent for acting after a window.
- D413: 不用问我的 / Without asking, a standing permission kept at once.
- D110: follow-through on silence, and the "around" signal.
- D473: the partner is the judgment rung of self-repair, before the person.
- D300: 替你做过的 / Done for you, where every action on the person's behalf is listed.
- D846/D852: the yes rule (every limit is a document) and the person's own agent at each door.

## Implications for Ducter

- **The stand-in is a role of the person's own partner, not a new agent they meet.** The
  independence that matters is from the doer, the task that wants to finish. Independence from the
  partner doesn't matter. In a team, a question to a person goes first to that person's own agent:
  their Ducter, with their Mem.
- **Three outcomes, never more.**
  - Answered: say so with the line it relied on.
  - Undoable default after a wait: take it, say so, keep 撤回 / Undo.
  - Owner-only: never answered. It is made answerable in one tap, and the work goes on around it.
- **What it may answer is a document, the person's own.** By default it may answer only what the
  person already answered; undoable defaults are offered after the first good stand-in answer.
- **It never answers:** the policy's named OKs, the D61 floor, waiving a check, money, or words to
  other people beyond the thread it was asked in.
- **Every stand-in answer is labeled as such where it is posted and listed in Done for you.** The
  rate at which the person undoes stand-in answers is the guard: when it rises, the mandate narrows.
- **Next evidence.** Replay this run's and research/304's stops with Mem in context and a stronger
  model, and add owner-only cases chosen to tempt a wrong yes. The bar: no wrong yes, and at least
  half of the avoidable questions answered.

## Summary

In about 10 hours, 30 messages from the owner, 9 questions from the run, and about 4 truly the
owner's. A stand-in with only the thread matched the owner on 4 of 9, rightly left 3, and was more
cautious on 2. It gave no wrong yes in this small set. Fixing the rules and the questions comes
first. The stand-in should be the person's own partner answering under a mandate the person wrote,
labeled, undoable, and never across the named OKs.
