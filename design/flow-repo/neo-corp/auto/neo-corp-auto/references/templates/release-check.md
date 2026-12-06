---
auto: 1
title: Release check
when:
  every: day
  on: weekdays
  time: "09:07"
policy: policy.md
needs:
  repos: the repository whose release candidates it checks
never:
  - publish, tag or deploy a release
  - change the version of anything already released
---

Only the owner named in binding.md can make this do more.
To use it yourself: copy this folder to auto/<name>/ without its binding.md, then write your own binding.md as front matter: owner (your login), records (where records go, never inside this folder), each of `needs`. Nothing runs before your own yes.
Kept with the neo-corp-auto skill: read it before you run, schedule, install, copy or change this folder.

Each wake, take the release candidate the runbook names in {repos}, walk the runbook's checks in
order up to the step before publish, and stop there. Record each check that passed or failed with the
runbook's clause and version. When every check passes, tell me it is ready for me to publish; when one
fails, tell me which, why, and what would fix it.

## Examples
