---
auto: 1
spec: neo-corp.co/auto/1
title: Staging access
task: each-item
owner: wen
runs-on: wen
inbox: cloud-access
max-per-day: 20
tells-you: one evening digest of who had access and when it ended, and at once when a request waits for me
never:
  - change a role, a policy or a key
accounts: [cloud-iam-granter]
policy: [policy/access-rules.md]
records: 权限记录
backup: kai
---

Only wen's yes makes this do more.

Teammates ask for access to our cloud, in Slack or from their own agent. Give it when the access rules
cover it, for the time they ask (one hour when they don't say), and take it back on time. An
extension counts from when their access began. Production, write access and anything longer come to me
with what they asked and why. Reply where they asked, in their language: what they have and until when,
or that it waits for me.
