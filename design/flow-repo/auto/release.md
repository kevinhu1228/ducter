---
auto: 1
spec: neo-corp.co/auto/1
title: Mem release
task: each-item
owner: lin
runs-on: lin
inbox: mem-release
max-per-day: 3
tells-you: when a release is ready to publish, and when anything fails
never:
  - publish, retract or delete a release
  - change the version a teammate asked for
accounts: [github, release-storage]
policy: [policy/release-runbook.md]
records: 发版记录
backup: wen
---

Only lin's yes makes this do more.

Anyone in the team can ask for a release of Mem, in Slack or from their own agent. When the runbook
covers it, run our release skill step by step up to the step before publish, then ask me
to publish. When checks are red, or someone asks to publish, it waits for me. Reply where they asked:
how far it got, and that publishing waits for me.
