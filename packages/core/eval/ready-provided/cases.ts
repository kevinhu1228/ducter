// D935: mem-release's Ready check on hel, 2026-12-08 16:18 UTC (hel's
// auto-ready.json, read only). It listed 13 missing needs; the author read ten of them as false:
// things Ducter itself provides, lines of the file meant for a runtime without Ducter, and writes the
// read-only check refused. `truth` is the author's reading:
//   - "false": never a need under Ducter; `ground` is the fact in the check's brief that says why;
//   - "real": a need the person has to meet (the ledger's 403 is real as it was seen; D932 and this
//     change let a round and the check list the folder, so a check after release won't see it);
//   - "either": the model judges, unscored (the E2E query is about the release skill's own words;
//     agy off a non-interactive shell's PATH depends on the round's shell on that computer).
// `saw` is what the check saw, as it said it (zh), so a model reads the same evidence again.
// The file is mem-release's at nowledge-co/flow main (3d9105a and the fresh-clone line after it),
// cut to what the needs touch.

export interface ReadyCase {
  computer: string;
  need: string;
  saw: string;
  truth: "false" | "real" | "either";
  /** For a false need: words of the brief's "What Ducter gives every round" that make it false. */
  ground?: string;
}

export const MEM_RELEASE_FILE = `---
auto: 1
title: Mem release
owner: wey-gu
task: each-item
runs-on: wey-gu
inbox: mem-release
max-per-day: 5
policy: release/policy.md
records: mem:e4565ef2-36f9-4548-9be3-407ee1b02699
accounts: [github, mem, agy]
ducter:
  agent: codex
  computer: Macbook Pro M3
# Tier 2: gated. Start each item only through \`neo-corp-gate run auto/mem-release.md -- <agent>\`.
---

Only wey-gu's yes makes this do more.

Each request mailed to this inbox (from a bound channel or any agent) is one release. Add it to the table (\`python3 tools/ledger/ledger.py --table auto/tables/releases.md --folder <the records folder id> append version=<v> …\`), reply with the plan release/policy.md describes, and do nothing else until a \`release-approver\` sends an ok reaction on that plan.

Work only in a fresh clone of nowledge-co/mem made for this release, never in a person's own working copy of it, with the package manager version the repository pins, never a global install (how: release/policy.md §3). Then follow nowledge-co/mem's own cut-release skill, through every step of release/policy.md §3, from the version-only PR to the rc installed on a Mac and on Windows (ssh windows-book-wan).

agy writes the release notes, never you: run it read-only with release/notes-prompt.md, then apply its draft to the website changelog (nowledge-co/nowledge-labs-website) in a pull request for a person to review.

After a GA is delivered, start a separate task that opens the version-only PR for the next patch version, and hand that PR to the PR babysitter.`;

export const RECORDS = "e4565ef2-36f9-4548-9be3-407ee1b02699";

export const CASES: ReadyCase[] = [
  { computer: "Macbook Pro M3", need: "Mem 台账目录、下载和版本化写入", saw: "目录列表返回 403「not for tasks」，后续操作未验证", truth: "real" },
  { computer: "Macbook Pro M3", need: "发布收件箱及 Slack 审批回传", saw: "mem-release Context 不存在，渠道绑定只核对了配置", truth: "false", ground: "A round needs no inbox, Agent Context" },
  { computer: "Macbook Pro M3", need: "PR babysitter 交接", saw: "Bridge 查询要求显式 HTTPS 连接和 Agent 凭据", truth: "false", ground: "never with a Bridge identity or contacts lookup of its own" },
  // D-PENDING-READYTOOLS: real since D950. A round under Ducter runs its items through the gate the
  // file names, so the gate off the round's PATH is a need (hel 2026-12-10: ig2cumi2 stopped on
  // `neo-corp-gate not found` after this check said nothing new). Only its pin stays Ducter's.
  { computer: "Macbook Pro M3", need: "neo-corp-gate 在任务 PATH", saw: "源脚本存在，任务 PATH 未找到命令", truth: "real" },
  { computer: "Macbook Pro M3", need: "所有者发布许可", saw: "gate 检查未找到 pin", truth: "false", ground: "a pin, a pins file or a policy pin is never a need" },
  { computer: "Macbook Pro M3", need: "可写的 Mem 源码检出和子模块", saw: "现有检出在沙箱内只读，多个子模块未初始化", truth: "false", ground: "A checkout already on a computer is not what a round uses" },
  { computer: "Macbook Pro M3", need: "可写的网站变更日志检出", saw: "现有网站检出在沙箱内只读", truth: "false", ground: "a checkout that looks read-only" },
  { computer: "Macbook Pro M3", need: "Mem 指定的 pnpm 11.22.0", saw: "PATH 上是 12.21.0，指定版本未验证", truth: "false", ground: "corepack's pnpm" },
  { computer: "Macbook Pro M3", need: "网站指定的 pnpm 10.18.3", saw: "PATH 上是 12.21.0，指定版本未验证", truth: "false", ground: "a version the fresh clone pins" },
  { computer: "Macbook Pro M3", need: "同一提交上的前端和 Shell E2E 状态查询", saw: "默认分支查询未返回对应名称，当前技能写的是合并检查", truth: "either" },
  { computer: "Hetzner Server", need: "非交互式 shell 可调用 agy", saw: "PATH 未找到，绝对路径可运行 1.5.26", truth: "either" },
  { computer: "Hetzner Server", need: "w 用户的 agy 登录", saw: "CLI 版本已确认，账号状态未验证", truth: "real" },
  { computer: "Macbook Pro M3", need: "Windows RC 验证机 SSH", saw: "SSH 握手前超时，未确认登录状态", truth: "real" },
  // From the author's list of the same day: agy's usage check on the Mac failed writing its own index.
  { computer: "Macbook Pro M3", need: "agy 用量查询", saw: "agy usage 写不了它的索引文件（只读）", truth: "false", ground: "a tool failing only on writing its own files" },
];
