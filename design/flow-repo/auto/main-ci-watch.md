---
auto: 1
spec: https://neo-corp.co/auto/1
title: Main CI watch
task: one
runs-on: wey-gu
when:
  every: 2h
  on: weekdays
  between: "09:00-19:00"
  zone: mine
tells-you: once per broken commit, and once when main is green again
never:
  - rerun or cancel a CI run
  - comment on a commit, a PR or an issue
  - push, revert or open a PR
accounts: [github-read]
---

Each wake, look at the latest CI runs on main in nowledge-co/mem. When a commit turns main red, tell me
once: the commit, who wrote it, the failing job, and the first error line that explains it. Remember
what you have told me. While main stays red from the same commit, stay quiet; a newer commit that
breaks it another way is a new one. When main is green again, say so in one line.
