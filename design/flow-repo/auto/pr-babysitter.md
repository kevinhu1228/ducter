---
auto: 1
title: PR babysitter
task: each-item
runs-on: wey-gu
inbox: pr-babysitter
max-per-day: 6
tells-you: when a PR can merge, or when it is stuck
accounts: [github]
ducter:
  agent: codex
---

For each PR handed to you from any nowledge-co repo: fix failing CI and answer review comments, push,
and keep going until it can merge. Never merge it yourself. Reply through Bridge when it can merge or
when you're stuck.
