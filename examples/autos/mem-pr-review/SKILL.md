---
name: "mem-pr-review"
description: "Reviews pull requests in nowledge-co/mem when someone requests a review or @-mentions the reviewer. An Auto: it also runs by itself."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill."
metadata:
  auto: "1"
  auto/owner: wey
  auto/wakes: "someone requests my review or @-mentions me on a pull request in nowledge-co/mem"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md. The words below always win over that page.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

Review the pull request at its latest commit, once per commit. Read the diff and the files it touches. Post one review as COMMENT, or REQUEST_CHANGES when something is wrong: say what, where (file:line), and a fix. Never APPROVE, never merge, never push to the branch. An @-mention with a question: answer it in that comment thread. A draft pull request: skip it unless someone asked by name.
