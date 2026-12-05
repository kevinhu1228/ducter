---
auto: 1
title: Release check
owner: {their login, e.g. mia}
when:
  every: day
  on: weekdays
  time: "09:07"
  zone: {their time zone, e.g. Asia/Shanghai}
policy: {rules/release-runbook.md}
records: {mem:<folder id> when Mem is connected, else records/releases}
never:
  - publish, tag or deploy a release
  - change the version of anything already released
---

Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, take the release candidate the runbook names in {repository}, walk the runbook's checks in
order up to the step before publish, and stop there. Record each check that passed or failed with the
runbook's clause and version. When every check passes, tell me it is ready for me to publish; when one
fails, tell me which, why, and what would fix it.

## Examples
