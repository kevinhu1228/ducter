---
auto: 1
spec: neo-corp.co/auto/1
title: Answers while I'm away
owner: {owner}
task: each-wake
when:
  every: 2h
  between: "09:00-19:00"
  zone: mine
policy:
  - {floor}
  - {keeper-words}
records: {records-folder, e.g. Records/answers}
until: {the date they're back}
tells-you: one morning line of who asked what, and what waits for me
never:
  - promise a date, a price or a decision for me
  - share anything from my own private notes
  - act on a request; only answer it
accounts: []
---

Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, read the questions people left for me (the inbox note in Mem, the issues assigned to me in
{repository}). Answer each one only from what the team's Mem already knows, with where and when it was
written; if Mem doesn't know, say I'll answer when I'm back. A request to do something is recorded as
asked and waits for me.

## Examples
