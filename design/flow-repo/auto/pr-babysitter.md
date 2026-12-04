---
ducter: auto/1
# Ducter runs this on its keeper's computer. Change it by pull request; see README.md.
title: Nowledge Mem PR Babysitter
run: per-item
keeper: wey-gu/hel
address: Nowledge Mem PR Babysitter
a-day: 10
speaks: When a PR can merge, or when I'm needed.
needs: [github]
---

做一个 Codex 的 loop agent，叫 Nowledge Mem PR babysitter，放在 Nowledge Bridge 里：我的 agent 把 PR 交给它，它修 CI 和评审意见，一直跟到能合并，再通过 Bridge 回话。
