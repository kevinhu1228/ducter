# 331: Why a weekend's work went the wrong way

2026-12-27, for D1192. Read only, from the Log of the author's own server and the code at 0.1.311: about 2.2 days of one
large piece of work done by one task. Counts and causes only; no message text here.

## What happened (VERIFIED, counted in the Log)

| Of the one task | Count |
|---|---|
| Events | about 18,700 |
| Reports | 324 (74, 164 and 86 a day) |
| Compactions | 122 |
| Compactions that sent the opening brief again | 122 |
| Compactions that carried the newest correction's key word | 3 |
| Compactions that also carried an Auto's standing words | 82, and those words were the opening brief itself |
| Inputs | 890: 447 from the runner, about 400 from the partner, 40 from Ducter, 2 typed by the person |

- The opening brief was about 665 characters and narrower than what the person wanted. They widened it in the
  conversation about 3.5 hours later. The brief sent again at each compaction never changed.
- Corrections went to the task as "this round only", and each was dropped when the next round began, minutes later.
- One wider correction was kept in an Auto's words for about 9 hours, until that Auto ended. After that nothing held it.
- Two goals ran, one general sentence each, 20 and 60 tries. Both ended out of tries, with 72 of 80 judged "better"
  (research/327). The judge had the goal's sentence and the try's report, nothing the person had said since.
- On the day the person was away: 99 reports. None was about one of the main things they had asked for, 3 were about how it
  looks, and 62 touched one narrow detail.
- Told in plain words to step back, the task itself found within about 3 minutes that it had been held to the wrong
  thing. The model could do it once the words reached it.

## What each cause is in the code (VERIFIED, 0.1.311; each has a test that fails there)

| Cause | Where |
|---|---|
| A correction said while a round runs is `next_round`, which lasts one round by definition, and the partner had to choose between it and `also` each time | `keeps.ts` `change`, `takeNext`; the `keep_change` description |
| A plain task hears only its brief and its last checkpoint after a compaction | `brief.ts` `afterCompaction`, `runner.ts` `onCompacted` |
| An Auto made from a task's own waits takes the opening brief as the person's words | `keeps.ts` `fromLoop` |
| Those words carry the date the Auto was made, so the reading of its rounds (D1130) could say the brief back as something the person "already said" that day, to go before anything older | `keeps.ts` `rulesSaid`, `toldLines` |
| What was added to an Auto is read only while that Auto is on | `keeps.ts` `standingFor` |
| A new session or another computer gets the last 5 lines the person typed since the last report, and nothing the partner passed on | `runner.ts` `carryOver` |
| The goal's judge sees none of the person's words | `until.ts`, `judge.ts` |
| The fresh look read Ducter's own wakes and tries as words passed on for the person, and kept only the last 6 | `fresh-look.ts` `inputFor` |

## The goal's judge, with and without the words (VERIFIED, haiku, made-up words, 3 runs each)

| The try | The person's words | Judged | Right |
|---|---|---|---|
| only polishes the weekly page | not shown (as before) | met | 0 of 3: it couldn't know |
| only polishes the weekly page | "by person, stop polishing the weekly page", "must work on a phone" | not met, naming both | 3 of 3 |
| does both | the same | met | 3 of 3 |
| does what the goal says | a word about something else | met | 3 of 3 |

INFERRED: that these causes are why the work drifted. They explain what the task was told at each step; how much a
better start (a shared understanding, one thing to look at first) would have saved isn't measured.

## Implications for Ducter

- What holds is what the person has said, newest first, with the brief as how it began. It is one reading of the Log, the
  same for every place that tells an agent, or a judge of its work, what the work is to be.
- A correction lasts unless the one who passes it on says it is for one time.
- Count again two weeks after 0.1.312: compactions that carry the newest correction (3 of 122 here).

**Summary:** the task did what it was told. Ducter told it the first brief 122 times, and the corrections once each.
