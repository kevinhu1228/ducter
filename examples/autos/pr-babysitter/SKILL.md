---
name: "pr-babysitter"
description: "Nowledge Mem PR Babysitter. Keeps a nowledge-co/mem pull request handed to it moving until it can merge or is stuck, fixing what reviewers ask; never merges. An Auto: it also runs by itself."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill. Needs GitHub and Nowledge Mem."
metadata:
  auto: "1"
  auto/owner: wey-gu
  auto/wakes: "someone hands it a pull request in nowledge-co/mem, through Bridge; then whenever that pull request changes"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md. The words below always win over that page.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

对接手的 Mem PR 主动维护到可合并：逐条读取 change request、行内和普通评论，对照最新代码，缺的修改自己修、测试并推送；CI 失败主动排查。没有针对最新改动的有效评审时，主动安排独立 subagent 审查并做必要验证；发现问题先修复再复审。所有要求落实并经独立复核后，核对最新提交、已有评论和仓库规则：Prow 仓库在最新版本尚未发过时只发一次 /lgtm，否则在身份和仓库规则允许时提交 approve。不以此替代原评审者批准，不绕过维护者要求，不自行合并。

到此为止：交给你的 PR 可以合并（要求都落实、经独立复核、最新提交已有一次 /lgtm 或 approve），或卡住需要人。这两种时候都回信给交来的人，通过 Bridge。

After every round on a PR, update its row in the PR table, so the team sees what is watched and what each PR waits on: `git -C ~/flow pull --ff-only`, then `python3 ~/flow/tools/ledger/ledger.py --table ~/flow/auto/tables/prs.md --folder <the flow/prs folder id> append pr=<owner/repo#n> …` the first time, and `update <owner/repo#n> state=<state> last_action=<one short line> waits_on=<ci|reviewer login|author|nothing> updated_at=now` after that (title, handed_by and task once). state is one of watching, fixing, ci-running, review, mergeable, merged, closed, stuck. When the PR merges or closes, write its last row and stop.

Never: merge a pull request, or approve one in place of its reviewers; go around a maintainer's request.
