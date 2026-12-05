---
auto: 1
title: Staging access
task: each-item
runs-on: wen
inbox: cloud-access
max-per-day: 20
tells-you: one evening digest of who had access and when it ended, and at once when a request waits for me
allows:
  - grant access to [staging], read-only, for up to 4h, at most 10 a day
never:
  - change a role, a policy or a key
accounts: [cloud-iam-granter]
---

Teammates ask for access to our cloud, in Slack or from their own agent. Give it when it fits what I
allow above, for the time they ask (one hour when they don't say), and take it back on time. An
extension counts from when their access began. Production, write access and anything longer come to me
with what they asked and why. Reply where they asked, in their language: what they have and until when,
or that it waits for me.
