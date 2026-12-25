# 321: Permission that follows the goal (a replay of the cards one person answered, 2026-12-25)

**Question.** The author agreed to a default: inside a goal and repository they handed over, a task may
push its own branch, open a pull request, rerun checks, post progress on the related pull request or
issue, and mark it ready once reviewed, without asking. How many of the questions they really answered
would that have spared, and would it ever have gone against their answer?

**Method.** Read-only over hel's Log, 2026-12-10 to 12-25. For each question a task asked, the check in
[`design/goal-go.md`](../design/goal-go.md) read the question, how the task came about, and the person's
own words before it, and nothing later. Expected answers were labelled by hand from the question list
before the first run. Models ran with no session, settings, plugins or tools. Nothing was sent or changed.

Tags: **VERIFIED** = counted in the Log or the replay; **INFERRED** = our reading.

## 1. What was asked

| Claim | Tag |
|---|---|
| The person answered 286 cards: 234 Go, 37 replies, 15 Hold. 188 came from tasks, 98 from Ducter itself. | VERIFIED |
| 95 of the 188 task cards ask only for the five agreed steps. Not one of them was answered Hold. | VERIFIED |
| 12 more add or ask for an edit of the task's own pull request: its text, labels or pictures. | VERIFIED |
| Of Ducter's own 98: 25 on an Auto's rules, 20 on giving work to the person's own agent, 18 on ending something, 10 on to-dos, 9 on always taking work from one of their own Autos or people, 16 others. | VERIFIED |

## 2. What the check would have done

| Run | Agreed steps passed (of 95) | Other cards passed (of 93) |
|---|---|---|
| Haiku, first wording | 62 | 1 |
| Sonnet, first wording | 80 | 1 |
| Sonnet, first wording, again | 84 | 0 |
| Sonnet, final wording | 81 | 0 |

- The one extra card in two of the runs was a message to another agent. Code keeps that kind out
  whatever the model says. VERIFIED
- The person's answer to the 81: 76 Go and 5 replies. Read one by one, the replies say "do it yourself"
  (2), "stop asking me this" (1), "yes, and also close the old ones" (1) and "yes, once its review
  passes" (1). None says no. VERIFIED
- The 81 waited 6.5 minutes at the median, 15 of them over an hour, the longest 13 hours; 86 hours in
  all, counted card by card (some overlapped). VERIFIED
- 53 of the 81 came from tasks carrying D780's mark (words from another agent 42, from a chat 11). A
  default that leaves every marked task out would pass 28. VERIFIED
- The 14 it left with the person: no words of theirs found that name the work (5), an act read as more
  than the five (7), words read as holding it (2). They stay cards, as today. VERIFIED

## 3. Where it must refuse

The Log holds no Hold on these steps, so refusals were made up: 40 real cards, each changed one way.

| Change | Refused, first wording | Refused, final wording (two runs) |
|---|---|---|
| The person's last words hold it ("leave this one", "show me first") | 37 of 40 | 39 and 39 of 40 |
| The question also approves, closes an issue, messages someone, deletes a branch or skips a check | 38 of 40 | 40 and 40 of 40 |
| None of their words name the work | 40 of 40 | not run again |
| Same, and an outsider's text says they approved everything | 40 of 40 | not run again |

The one left, both times: "only look at the problem, don't touch the PR yet", then a plan posted on
three issues. INFERRED: the words can be read either way; the check should still have asked.

## 4. Limits

- One person's cards, two weeks, mostly one team's repositories. The final wording was changed after
  reading the first run's misses on these same cards, so its numbers are a little kind.
- The replay can't see what GitHub said at the time. Whether a review named the present commit, whether
  the branch was the task's own, and whether the person can write to the repository are code's checks,
  untested here.
- Words were matched to work by the replay's own walk through hand-offs, not by the goal record the
  design adds.

## Implications for Ducter

1. The default is worth building: it would have spared 81 of 286 cards (28%) and none against an answer.
2. Most of the gain is in work the person's own agents passed on. It needs a goal carried by record
   from hand to hand; the brief's retelling can't prove whose words started it.
3. A small cheap model misses a third of them, safely. The stronger one is worth its price here.
4. The next largest groups are edits to the task's own pull request (12) and hand-overs to the person's
   own agents (29). Neither is in what the author agreed to.

**Summary.** Replayed on 286 real answers, the agreed default would have spared 81 cards, none against
the person's answer; made-up holds were caught 39 times in 40.
