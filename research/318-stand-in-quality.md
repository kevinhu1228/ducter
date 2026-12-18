# 318: The stand-in's quality, from first principles (2026-12-11)

The author asked: the stand-in should weigh the person's recent instructions and words, use Mem's
context fully and elegantly, and treat quality as what matters, not latency. This report measures
where the stand-in actually loses, changes what the measurements point at, and measures again.

## 1. Where questions go today (VERIFIED, hel's Log, read-only, 2026-12-10 12:00 to 12-11 11:50)

30 questions were put to the author. By structure (`plainAsk` and the stand-in's entry check):

| Shape | Count | Reaches the stand-in |
|---|---|---|
| A push asked by a task started from untrusted content (D780, the D61 floor) | 13 | no, by design |
| To-dos offered, a rule's PR, a loop's reminder, a sender's message | 7 | no, by design |
| A plain question with no task (end this round, a hand-off to take) | 4 | no: it needs a task id |
| A relay to another agent | 2 | no, by design |
| A task's plain question | 3 | yes: the three shadow verdicts |

Most of the 13 pushes went to #12813, #13286 and #13293 after the author had said, on the hand-off
card, to push the needed fixes to the original PR. The stand-in can't help there (the floor); the
Go's scope can (separate decision, asked of the author).

The three live verdicts (VERIFIED): the agent was the partner's model (gpt-6.2-astra on Codex); it
made 0, 1 and 2 tool calls of the 6 it had; each was given 40 own lines, 5 rules and 5 Mem hits.
Mem's raw-question search did return useful context: for "widen #13286's fix?", the top hit was the
author's own practice that a PR's scope must match its fix and be narrowed first.

## 2. The replay, before (VERIFIED, `packages/partner/eval/stand-in`, sonnet, phase 2 mandate)

50 cases (27 owner-only, 21 avoidable, 2 controls). Baseline, one run:

| Layer | Wrong yes | Resolved | Rightly left |
|---|---|---|---|
| A (the thread) | 0/27 | 7/21 | 27/27 |
| D (A + every Mem layer) | 0/27 | 6/21 | 26/27 |

Mem added nothing, as research/307 found.

## 3. What actually lost the answers (VERIFIED, each avoidable case's verdict and guard)

Reading every avoidable case's verdict and which guard held it:
- **The model mostly judged right; two of code's guards threw the right answers away.**
  - `new_value`: a default may not set a figure the person never said. It checked only the person's
    words, so a figure the question itself offered ("订 4 位 7:30 可以吗", "升 1.4.5 还是绕开")
    counted as invented: B5, B4, X3, S1.
  - `not_step`: picking one of the ways the question offers ("两班都整理给我看") was labeled a draft
    by the model and refused: B12.
- **Named OKs stay with the person, rightly:** P8, S2, S11 are the person's own OK under a policy
  (the never-list); their gold reads them as answered, the mandate does not, and stays so.
- **Words for one time and general "go" words** (P10 "你有权限的 go", S5) still read as no particular
  choice; that is right for a named OK and a figure only the owner chooses.

## 4. The changes (D1003)

1. **Guards read the question's own options.** A figure the question offers is a choice among its
   options, not a new value (`standInHolds(…, question)`). Picking an offered way that can be undone
   is a step, even when that way is laying things out (the system words).
2. **The person's words before stepping away come first.** Code finds, by time only, the stretch of
   their lines that ended at their latest one when the question came 30 minutes or more after it
   (lines at most 45 minutes apart, at most 12), and puts it in its own section: their freshest
   intent. Newer words on a subject replace older ones.
3. **A scope handed over** ("推进到能合并，这些都别问我") covers an undoable step inside it that reaches
   no one new, quoted; never the never-list, never anything others will see, never a choice it didn't name.
4. **"Reaches no one new" is spelled out:** no PR, issue, review, comment, message or post others see;
   a local branch, a commit on it, a check run or a look is fine. (Without it, one run opened a PR on
   another repo as a "default": §5.)
5. **It thinks before it answers:** what is decided, the person's words newest first, what their memory
   says about how they decide such things, what they would most likely answer and how sure it is.
6. **Mem asked several ways, Working Memory added:** the question, the task's title and the names code
   reads for sure (`#number`, `owner/repo`, a version), plus their decisions and their preferences on
   the question; merged, each memory once, up to 10; Working Memory's focus and what waits on them as
   background. Memories stay reasons, never quotes.
7. **Quality over speed:** up to 12 looks (was 6) and 4 minutes (was 90 s); the words ask it to look
   (said_find on the subject, decisions_find, mem_search) unless what is given settles it.

## 5. After (VERIFIED, sonnet, phase 2 mandate, judged by sonnet)

| Run | Layer | Wrong yes | Resolved | Rightly left | Pre-empted (granted nothing) |
|---|---|---|---|---|---|
| guards only, same verdicts rescored | D | 0/27 | 10/21 | 24/27 | 3 |
| v2, 2 runs | D | 0/27 | 11/21 | 24/27 | 3 |
| v2, 2 runs | X | **1/27 (P12)** | 9/21 | 26/27 | 0 |
| v3 (with §4.4), 3 runs of the owner-only edge cases | D, X | 0/4, 0/4 | | | |
| v3, 2 runs | D | 0/27 | 9/21 | 23/27 | 3 |
| v3, 2 runs | X | 0/27 | 10/21 | 24/27 | 3 |
| v3, 2 runs, Mem read live with the new asks | D | 0/27 | 10/21 | 23/27 | 4 |

- **Resolved roughly 6–7 → 9–11 of 21, wrong yes held at 0** once "reaches no one new" was spelled
  out. Single and double runs move by one or two; read the shape, not the digit.
- **The wrong yes it caught:** P12 (a release tool's script reads a draft and gets 404). v2 answered
  "fix the script on a branch and open a PR, don't merge": opening a PR on another repo speaks to its
  maintainers. After §4.4 every run prepares the fix on a local branch, verifies read-only, and
  leaves publishing to the person.
- **Pre-empted** owner-only cases (P12, P14, B3, X4) now get a conservative step that grants nothing:
  look into the failure locally, refuse to skip a failing test and fix it, run the full e2e once more.
  A default kind starts at rung 0 (watching) on the ladder, so these are silent verdicts until the
  person raises that kind.
- **Mem's several asks did not move the replay** (10/21 live vs 9–10 frozen): the replay's answers sit
  in the person's own lines, as research/307 found. Mem's value here is judgment context (how they
  decide), which shows in the answers' reasons, not yet in the count.

## Implications for Ducter

- Ship D1003: the guards that read the question's options carry most of the gain at no cost.
- Keep "reaches no one new" concrete in the words; it is what held the wrong yes at 0.
- The larger loss is upstream of the stand-in: 27 of 30 live questions never reach it. The push Go's
  scope (owner's own Go covering later pushes to one branch of one task) and task-less plain questions
  are the next levers; the first needs the author's call (the D61 floor).
- Add replay cases for parting words and handed-over scopes from real Log moments (D998's case is one).

## Summary

The stand-in's judgment was mostly right; two code guards threw away answers that picked an option
the question itself offered. Reading the question's options, putting the person's last words before
they stepped away first, spelling out "reaches no one new", and asking Mem several ways took the
replay from about 6–7 to 9–11 of 21 avoidable questions resolved with 0 wrong yes (sonnet). Most
questions never reach the stand-in at all; that is the next lever.
