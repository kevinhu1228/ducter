---
auto: 1
spec: https://neo-corp.co/auto/1
title: Support drafts
task: one
runs-on: wey-gu
when:
  every: 30m
  on: weekdays
  between: "09:00-18:00"
tells-you: once a batch of drafts is ready
never:
  - send, forward or delete any mail
  - promise a refund, a date or a feature
  - write more than 10 drafts in a day
accounts: [gmail-drafts]
---

Each wake, read the new mail under the Support label. For each message that needs an answer, write a
reply as a draft in its thread: short, warm, and about exactly what they asked, with a link to the page
in our docs that helps, when there is one. Put anything about lost data, a broken sign-in or a payment
at the top of the batch. Remember which threads you have drafted, and draft one again only when they
write again. Where you aren't sure what is true, say so in the draft rather than guess.
