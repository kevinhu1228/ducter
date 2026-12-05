---
auto: 1
title: Mem release
task: each-item
runs-on: lin
inbox: mem-release
max-per-day: 3
tells-you: when a release is ready to publish, and when anything fails
allows:
  - run the release, stopping before [publish], when checks are green
never:
  - publish, retract or delete a release
  - change the version a teammate asked for
accounts: [github, release-storage]
---

Anyone in the team can ask for a release of Mem, in Slack or from their own agent. When the checks for
that version are green, run our release skill step by step up to the step before publish, then ask me
to publish. When checks are red, or someone asks to publish, it waits for me. Reply where they asked:
how far it got, and that publishing waits for me.
