# 在你交代的事里直接做 / Goes ahead inside what you handed over

What a task may do without asking, tied to the goal the person handed over. **Status: proposed (D1135),
nothing built.** Evidence: [`research/321`](../research/321-goal-scoped-permission.md).

## The person first

- **The heavy developer** hands over a week of fixes and leaves. *Before:* each push, pull request and
  rerun waits for a tap; the work stops for hours on things they already asked for. *After:* it goes
  on, and what reaches them is a real choice. 放心: every step is in Done for you with their own words.
- **The consumer** rarely meets it: nothing here covers mail, money or messages. Those still ask.
- **The fresh user** sets nothing up. The first time, one line says what went and how to take it back.

## The shared cause

Permission today hangs on a kind of step, an owner, one task or one Auto (`standing.ts`). Work moves
through several tasks and is retold at each hand-over, so the task that asks can't show it is still doing
what the person asked. It asks again, though they answered at the start.

## The goal, one record

A **goal** is made by code when work starts, from exactly one of:
1. the person's own message that opened the work;
2. their words in an Auto;
3. their own Go on a card that names the work (a pull request, an issue, a hand-over).

It holds a pointer to those words, the repositories they or that card name (else the one the task was
opened in), and the items it covers. `task_open` and a hand-off carry the goal's id. A hand-off can
narrow a goal, never widen it. Relayed, forwarded or shared words, a brief, a report and another agent's
message never make one. No goal, no default: the task asks, as today.

## What it covers

| Goes without asking | Still asks |
|---|---|
| Push the work's own branch | The base or a protected branch, a force push, deleting a branch |
| Open the work's pull request | A repository the person can't write to |
| Rerun its checks | Skipping or passing by a check, a review or a rule |
| Progress on the related pull request or issue | A message to a person or a chat, a new issue, closing one |
| Mark it ready once reviewed | Approving, `/lgtm`, merging: each repository's own flow decides |

Also always asked: spending, deleting data, keys and sign-ins, publishing or deploying, a choice between
outcomes, anything beyond the goal.

## The check

One place, when a task asks (`report_to_main` with a step), before any card:

1. **Code, first.** A plain question (never the floor); a goal of the person's own; the repository and the
   item are the goal's; the person can write there; the branch is the work's own.
2. **The model judges three things**, from the question and the person's own words, newest first: every
   act the question asks for; which words handed this over; whether any later words hold it. When unsure,
   it is held.
3. **Code, again.** Every act is one of the five; the words named exist and are the person's; nothing holds.
   Ready also needs D1120's conditions: another task than the writer reviewed the present commit, no hold
   label, the commit unchanged when it is marked.
4. **Ducter takes the step** through its own audited path, reads it back, and tells the task.

Anything short of that, a slow answer or an error is the card, as today. A question that mixes a covered
step with another stays whole on the card. More than six covered steps on one goal in ten minutes stops
the default for that goal and asks once.

An unmarked task with a goal is told in its brief that the first four go without asking, so it doesn't
stop at all. Ready always goes through the check.

## Work that came through someone else's words

D780 keeps a task that carries outside words from pushing by itself, and no standing go reaches it. In the
replay 53 of the 81 spared cards were such tasks, mostly the person's own work passed between their own
agents. **Proposed change:** the mark stays, the words stay data, and the task's own `git push` is still
refused. Ducter may take the five steps for it only when its goal is the person's own words or their own
Go, by record. An outsider's request with no such Go asks every time, as now. This loosens a safeguard, so
it needs the person's own yes, apart from the rest.

## What the person sees

- **No card** for a covered step. **Done for you** lists it, with **你交代过：「…」 / You handed this over: “…”**.
- **The first time**, one line: **这件是你交代过的，我直接{did}了：{link}。以后这样的不再一一问你；想先看，说一声。 /
  You handed this over, so I went ahead and {did}: {link}. I won't ask each time; say so if you'd rather
  look first.**
- **Settings, Without asking:** a switch, **在你交代的事里直接做 / Goes ahead inside what you handed over**, on
  by default, with the two columns above in plain words.
- **"先问我" / "ask me first"**, about one piece of work or all of it, holds at once.

## Not in what was agreed, worth a decision

- **Its own pull request's text, labels and pictures:** 12 cards, every one answered Go. Recommended: include.
- **Passing the goal's work to the person's own agents:** 29 cards; 25 Go, 4 replies that repeat the request
  in full. It reaches no one outside. Recommended: include, within the same goal and repository.

## Building it

1. The goal record on `task_open` and hand-offs, shown nowhere yet; count how many tasks get one.
2. The check, silent: it records what it would have done beside the real card, for a few days on hel.
3. On, if it never went against an answer in that time. Then the brief's lines and the Settings switch.
4. D1120's per-Auto ready permission and D1004's later pushes fold into it; what people kept stays valid.

**Done means:** no covered step went against the person's words, cards on these steps down by at least
two thirds, and made-up holds still refused at 39 in 40 or better.

*Tradeoff:* a wrong pass puts a branch, a pull request or a comment in front of the team before the person
saw it. *Alternative not taken:* a longer list of kinds to always allow; it can't tell work the person
handed over from work they didn't.
