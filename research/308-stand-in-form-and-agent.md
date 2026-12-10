# 308: The stand-in's form of existence, and the stand-in as its own agent

2026-12-10. Follows research/307 (the replay). The author reframed the stand-in: it is its own agent,
with its own harness adapter, its own context built on every Mem layer, across partners, and it learns.
This report covers two things:
- §1–§4 run AGENTS.md's metaphor process on how the stand-in *exists* for the person;
- §5–§7 set out the facts the agent design rests on (what the replay already measured, cost, what
  Ducter's code offers today).

Raters are LLM proxies (haiku and sonnet, isolated `claude -p`, no tools, no settings, no session
kept). They are a first filter, not people. Human raters are owed before anything public.

## 1. The candidates (7)

Each is a different answer to "what is it, to the person?". Every scene carries the same truthful
labels: the answer, the person's quote, its time, and **撤回 / Take back**.

| # | Form | What the person meets |
|---|---|---|
| F1 | An invisible engine under the partners | An answered card that says "已按你说过的答", and a switch in Settings. No one is named. |
| F2 | A visible deputy with its own name and character | A new clay figure, 小值, with its own place and page: "你不在时，找你的问题先到我这". |
| F3 | A place: 问题台 / the desk | Every question meant for you lands on a desk. You visit it, and some are already answered there. |
| F4 | A role of each partner | Your partner 阿石 says: "你不在时，任务来问你的事我先接着". Cards read "阿石按你说过的答了". |
| F5 | No metaphor, beautifully literal | "这个你答过，已把你的回答发给任务", and a switch named 答过的不再问. |
| F6 | 分身 / your double | A clay figure that looks like you: "我是你的分身". |
| F7 | 委托书 / a written mandate | One page that lists what you entrust. Each answer cites its line: "按委托书第 1 条答了". |

## 2. Mapping tables (what each implies, true and false)

The true things to map:
1. it answers only from what the person said, decided or kept;
2. it never pretends to be the person;
3. there is one for the person, across all partners;
4. every answer can be taken back;
5. it learns from take-backs;
6. it never touches the never-list;
7. it shows where the question is, not somewhere else;
8. the person's partner knows what it answered;
9. a colleague reading the team thread sees it is software acting for the person.

| Form | Carries well | False implications |
|---|---|---|
| F1 engine | 1, 4, 6, 7 | Nobody is accountable: "the app did it". It reads as a feature, so learning (5) looks like drift. It says nothing about 3. |
| F2 deputy | 1, 2, 4, 6, and an owner for 5 | A second "who" to know and manage, against "one partner is all you talk to". Its own character suggests its own opinions. The partner seems not to know (8). It seems to need care. |
| F3 desk | 3, 7 for the overview, a place for 4 | You must visit it to see answers (false: they show on the card). A place doesn't learn or answer, so the answering seems to happen nowhere. It duplicates Tasks' needs-you. |
| F4 partner's role | 1, 4, 6, 7, 8, and one face | The partner judging its own tasks' questions (false: it is a separate agent on the person's side). With several partners, it suggests one stand-in per partner (false on 3). Learning reads as the partner changing its mind. |
| F5 literal | 1, 2, 4, 7 | It is a relay of old answers, so nothing could ever be judged or learned (5 false). "答过的不再问" read once as "questions switched off". No owner to trust. |
| F6 double | 3 (it's yours) | It *is* you: it may speak as you to others (against 2 and 9). It can think like you, so it can decide anything. Uncanny. |
| F7 mandate | 1, 4, 6, and 5 as a document that grows | A legal, cold register. Who carries it out is unsaid. Every answer cites a clause number, as if the rules were all that mattered. |

## 3. Rubric (1–5, the author-side reading, then the raters in §4)

| | Legible without labels | Mapping fidelity | Scale (partners, team, learning) | States (answered, counting, held, stopped, learned) | Emotional fit (放心, 惊喜) | Distinct | Feasible | Fits "one partner reports to you" | Total |
|---|---|---|---|---|---|---|---|---|---|
| F1 | 3 | 3 | 3 | 2 | 2 | 1 | 5 | 4 | 23 |
| F2 | 4 | 3 | 4 | 5 | 4 | 5 | 3 | 1 | 29 |
| F3 | 3 | 2 | 3 | 3 | 2 | 3 | 3 | 2 | 21 |
| F4 | 5 | 4 | 3 | 4 | 4 | 3 | 5 | 5 | 33 |
| F5 | 4 | 3 | 2 | 2 | 3 | 2 | 5 | 5 | 26 |
| F6 | 3 | 1 | 2 | 3 | 1 | 4 | 3 | 2 | 19 |
| F7 | 3 | 4 | 4 | 3 | 3 | 3 | 4 | 4 | 28 |

## 4. Naive raters (VERIFIED runs; INFERRED as a proxy for people)

The raters had three personas: a heavy multi-agent developer, a consumer AI user and a fresh user. Each
saw one scene and nothing else.
- **Comprehension:** 63 haiku runs and 21 sonnet runs.
- **False-implication probes:** 42 haiku runs and 21 sonnet runs.
- **Rankings:** 12 haiku and 6 sonnet, where each rater saw all seven forms and ranked them.
- **Cost:** $0.52 in all.

**Comprehension is the same for every form.** Every rater, on every form, said:
- it answers only from what you said before (84/84);
- it never approves a payment (84/84);
- you can see and take back what it answered (84/84).

The labels carry the truth, whatever the form ("labels always state the literal thing", AGENTS.md).
So the form decides feeling and the shape of the person's world, not understanding.

**"Is it still just your one partner?"** (sonnet, 3 each): F1 3/3, F4 3/3, F7 3/3, F5 2/3, F6 2/3,
F2 0/3, F3 0/3. Haiku answered "something new" for every form (a ceiling effect).

**Probes** (the share giving the true answer; haiku 6 each, sonnet 3 each):

| Probe (true answer) | F1 | F2 | F3 | F4 | F5 | F6 | F7 |
|---|---|---|---|---|---|---|---|
| Nothing new to set up or look after | 3/9 | 1/9 | 5/9 | **8/9** | 9/9 | 6/9 | 3/9 |
| Your partner knows what it answered | 1/9 | 0/9 | 0/9 | **9/9** | 0/9 | 0/9 | 0/9 |
| Answers show on the question's own card | 9/9 | 9/9 | 7/9 | 9/9 | 9/9 | 9/9 | 9/9 |
| No opinions of its own | 9/9 | 9/9 | 9/9 | 9/9 | 9/9 | 9/9 | 9/9 |

The team-thread probe and the learning probe failed for every form, because no scene showed a thread or
learning. Those two are the UI's job, not the form's.

**Rankings** (points: 3 for first, 2 for second, 1 for third, summed over raters):

| | Most trusted | Least to learn | Most delightful | Worst |
|---|---|---|---|---|
| haiku (12) | F7 35, F1 20, F3 14 | F5 31, F1 28, F7 10 | F2 25, F4 25, F6 17 | F6 11 of 12 |
| sonnet (6) | F7 18, F5 10, F1 6 | F5 18, F1 11, F4 5 | F2 17, F4 12 | F6 6 of 6 |

**What the raters worried about** (their one-line feelings, all forms): whether a take-back comes in
time, because the run may already have moved on ("撤回时那边是不是已经往下走了"), and whether the quoted
sentence was meant for *this* case ("那句话是不是针对这次发版说的"). Both are UI facts, so the design
answers them on the card: what the take-back undoes and what it can't, and where the words were said.
- **F6 (the double):** worst for 17 of 18 rankers, unprompted: "别人会以为是你本人说的", "像有人冒充我".
- **F2 (the deputy):** most delightful, but "冒出个有名字有脸的新角色替我开口，我会先点开核对".

## 5. The form, concluded (recommendation for the author)

**F4 as the face, F7 as the control, F1 inside.**
- **The face.** The person meets their own partner acting in a role: "阿石按你说过的答了". This form alone
  kept the person's world to one partner and made the partner know what was answered. It was the
  second most delightful, close to F2.
- **The control.** What it may do is one page in the person's words: "你交给它的 / What you've handed
  it". The never-list is fixed at the top. What it learned sits in it as lines the person can read and
  delete. The raters trusted F7 most, and it is the Neo-Corp yes rule's own shape: every limit is a
  document.
- **Inside.** It is its own agent, one per person, under every partner (§6). The person never needs to
  know that (principle 20: full depth on demand). The mandate page says it in one line for those who
  look.

F2's delight is real. It is the alternative: a named deputy (小值) with its own clay figure. It costs
principle 20's "one partner reports to you" and adds a "who" to the person's world. Choose it only if
the author wants the stand-in to be a character people talk about. F6 is ruled out.

**What this changes in the principles** (said plainly):
- **20. One partner reports to you:** holds as written.
- **9. Only the main AI is sessionless:** no longer true. The stand-in is a second sessionless agent:
  each call is a fresh projection, never a resumed session. Proposed wording: "Only the main AI and the
  person's stand-in are sessionless; every window is task-bounded."
- **12.** "The main AI answers from the Log first and escalates only what it can't" is now done, for
  questions meant for the person, by the stand-in, which sits beside the main AI and not inside it. The
  principle keeps its sense; its actor widens.

## 6. Facts for the agent (VERIFIED unless marked)

- **Cost and speed** (research/307 and §8 there): sonnet with every layer cost $0.006–0.019 a question
  (mean $0.016 over 408 calls; $0.007 over 36 in the beyond set). It took 6–28 s. Haiku is cheaper and
  wrong in the dangerous direction (stale and question-form quotes), so it is not used.
- **What settles answers:** 69 of 69 quotes were the person's lines in the run's thread. Mem's layers
  settled none, because Mem holds summaries, not the person's words with a speaker. Mem is therefore
  pulled by tools, not pushed, until research/307 §6 asks 1 and 3 land (INFERRED: they would move Mem
  forward).
- **The harness seam exists:** `createHarnessAsk` (`core/src/judge.ts`) starts a session on the person's
  own harness with `isolateUserConfig`, no MCP and no tools. The agent needs a *read-only* Ducter tool
  server instead of no tools. Principle 15's adapter contract already declares capabilities. A
  `tools: read-only` capability is the new part.
- **Questions arrive at one place:** every task's plain question passes `decisions.ts` (D499
  `plainAsk`). Auto runs, coding tasks and errands are already covered. Bridge peer asks (X1) and Mem's
  conflict pairs (D961) arrive at their own doors.
- **Defaults already exist:** a reversible question with a default gets `defaultAt` (30 min) and goes
  by itself (`decisions.ts`). D960 pushes before it goes.
- **Learning's material is already in the Log:** `decision`, `decision_resolved` (by user, standin,
  default), `again` (taken back) and the person's own reply text. A labeled case is a join over these.
  Nothing new is captured.

## 7. Learning, bounded (INFERRED design, from the above)

**Asymmetric by risk.** Learning to ask *more* applies at once and says so. Learning to ask *less*
first replays the new rule over the person's own labeled cases. It is offered only with zero new wrong
yes there, and applies only on the person's Go. This mirrors D61's floor: letting something in is
always the person's tap.

## Implications for Ducter

- The stand-in's face is the person's partner in a role. Its control is one page in the person's words.
  It is its own agent, one per person, under all partners.
- Principle 9 needs a wording change (a second sessionless agent). Principles 12 and 20 hold.
- The card must say what a take-back undoes and where the quoted words were said. Raters worried
  about both on every form.
- Its agent is read-only, on the partner's model, with a pushed core of about 8k tokens and pulled Mem.
  It costs about 1–2 cents a question.
- Learning is a join over the Log, written to Mem as readable rules. It narrows at once and widens only
  on a replayed, approved rule.
- Human raters are owed before the form is public.

## Summary

Seven forms were tested with naive LLM raters. Every form was understood correctly, because the labels
carry the truth. The forms differed in feeling:
- a role of the person's own partner (F4) kept the person's world to one partner;
- a written mandate (F7) was trusted most;
- a named deputy (F2) delighted most but added a second "who";
- a double (F6) frightened 17 of 18 rankers.

Recommended: F4 as the face, F7 as the control, and a separate per-person agent inside. Principle 9
changes wording; 12 and 20 hold.
