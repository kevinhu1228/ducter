---
auto: 1
spec: https://neo-corp.co/auto/1
title: 每周论文
task: each-wake
runs-on: wey-gu
when:
  every: week
  on: [fri]
  time: "16:00"
  zone: Asia/Shanghai
tells-you: 写好时
never:
  - 付费下载论文
  - 替团队订阅任何东西
accounts: [slack-team]
---

读这一周 arXiv 和各家实验室博客上关于 agent 记忆、长上下文和多 agent 协作的新论文。挑出最值得团队读的
五篇，每篇三行：它解决什么问题，怎么做的，对我们做记忆和 Bridge 有什么用。附原文链接。宁缺毋滥，这周没有
好的就说没有。写成一页中文，发到 Slack 的 #team 频道，让大家下周一组会前读完。
