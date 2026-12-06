---
auto: 1
title: PR babysitter
when:
  every: 1h
  on: weekdays
  between: "09:00-19:00"
policy: policy.md
needs:
  repos: which repositories' pull requests it keeps green
never:
  - merge a pull request
  - force-push, or rebase a branch others can see
---

Only the owner named in binding.md can make this do more.
To use it yourself: copy this folder to auto/<name>/ without its binding.md, then write your own binding.md as front matter: owner (your login), records (where records go, never inside this folder), each of `needs`. Nothing runs before your own yes.
Kept with the neo-corp-auto skill: read it before you run, schedule, install, copy or change this folder.

Each wake, for each open pull request by the owner in {repos}, keyed by its number and
head commit: if a check fails for a reason the PR's own change caused (lint, a type error, a test the
change broke), fix it and push a new commit to the PR's branch; if the branch is behind its base, merge
the base into it when that merges cleanly, otherwise tell me; answer review comments that ask for a small
change. Leave everything else. Write one record per PR per head commit that you changed or that needs me
(fields: repo, pr, head, what you did). Tell me once when a PR is green and approved, and once when one
is stuck.

## Examples
