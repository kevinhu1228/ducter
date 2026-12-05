---
auto: 1
spec: neo-corp.co/auto/1
title: PR babysitter
owner: {owner}
task: each-wake
when:
  every: 1h
  on: weekdays
  between: "09:00-19:00"
  zone: mine
policy:
  - {floor}
  - {keeper-words}
records: {records-folder, e.g. Records/PR babysitter}
tells-you: when a PR is ready to merge, or stuck
never:
  - merge a pull request
  - force-push
accounts: [github]
---

Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, for each open pull request by {owner's GitHub login} in {repository}: if a check fails for a reason the PR's
own change caused (lint, a type error, a test the change broke), fix it and push to the PR's branch
(fetch the branch, or use the GitHub tools you have, when it isn't in your clone); if the
branch is behind its base and rebases cleanly, rebase it; answer review comments that ask for a small
change. Leave everything else. Write one record per PR per wake that changed something. Tell me once
when a PR is green and approved, and once when one is stuck.

## Examples
