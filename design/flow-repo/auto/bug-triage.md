---
auto: 1
spec: https://neo-corp.co/auto/1
title: Bug triage
task: each-wake
runs-on: wey-gu
when:
  every: day
  on: weekdays
  time: "09:00"
  zone: mine
tells-you: only when a new bug looks urgent
never:
  - comment on, label, assign or close issues
accounts: [github-read]
---

Read the issues opened in nowledge-co/mem since your last wake. For each bug report, say in one line
what breaks and for whom, whether its steps are enough to reproduce it, and which earlier issue it
repeats, if any. Urgent ones first: data lost, sign-in broken, or many people hit at once. Leave
questions, ideas and feature requests out.
