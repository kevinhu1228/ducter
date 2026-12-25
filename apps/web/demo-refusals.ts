// D1159: a no with its ways on, as a demo core both clients read: a finished branch whose draft PR
// has files that look like keys and whose merge hits a conflict; a PR ready to merge on a computer
// not signed in to GitHub; one whose checks still run (Merge when it's ready waits); one that
// stopped waiting. gh is a small pretend one here, never this machine's.
//   DUCTER_PORT=7559 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-refusals.ts
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { refuse } from "@ducter/protocol/src/refusals.ts";
import type { Bodies, Place } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-refusals-"));
const now = Date.now();
const iso = (min: number) => new Date(now + min * 60_000).toISOString();
const REPO = "nowledge-co/mem";
const HEAD = "e2b8b625ff6a9de8a3fa5de2bbfb9b3bd72f294d";

const signedOut = async (args: string[]) => (args.join(" ").includes("graphql") ? { code: 1, out: "", err: "To get started with GitHub CLI, please run:  gh auth login" } : { code: 1, out: "", err: "" });
const core = startCore({
  dataDir, push: false, persona: { id: "default", name: "Ducter", identity: "" }, ooSource: noOo, hostname: process.env.DUCTER_HOST || "127.0.0.1", port: Number(process.env.DUCTER_PORT ?? 7559),
  work: { exec: async () => ({ exitCode: 1, stdout: "not in the demo" }), ownedEveryMs: 24 * 3_600_000 },
  prMergeGh: { run: signedOut as never },
});
core.setRunner({
  ...stubRunner(core),
  openPr: async (_id: string, o?: { without?: boolean }) => (o?.without ? { ok: true, message: "", ref: `https://github.com/${REPO}/pull/11092` } : refuse("key_files", { files: [".env.local", "deploy/prod.pem"] }, [{ do: "act", action: "open_pr", how: "without" }, { do: "changes" }])),
  merge: async () => refuse("conflict", { branch: "ducter/release-notes", base: "main", files: ["docs/releases/2026-12.md", "docs/README.md"] }, [{ do: "ask" }, { do: "changes" }]),
} as never);
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });

const repo = (branch: string): Place => ({ kind: "repo", device: "local", repoPath: "/root/code/mem", worktree: `/root/code/mem/.worktrees/${branch}`, branch: `ducter/${branch}`, baseBranch: "main", hasRemote: true });
async function finished(id: string, title: string, branch: string, summary: string, pr?: string) {
  core.log.append({ stream: `task:${id}`, origin: "you", kind: "task_open", body: { taskId: id, title, project: "mem", place: repo(branch), harness: "claude-code", model: "opus", brief: title, origin: "you" } });
  core.tasks.setState(id, "working", "hot");
  await Bun.sleep(20);
  core.log.append({ stream: `task:${id}`, origin: "task", kind: "report", body: { taskId: id, state: "done", summary, questions: [], evidence: pr ? [{ kind: "url", label: `PR #${pr}`, ref: `https://github.com/${REPO}/pull/${pr}` }] : [], branch: { commits: 3, uncommitted: false, files: 4, adds: 142, dels: 37 } } });
  core.tasks.setState(id, "done", "parked");
}
type Standing = NonNullable<Bodies["owned_news"]["seen"]["standing"]>;
const looked = (id: string, pr: string, standing: Omit<Standing, "at">) =>
  core.log.append({ stream: `task:${id}`, origin: "system", kind: "owned_news", body: { taskId: id, pr: `${REPO}#${pr}`, news: [], seen: { since: iso(-90), from: "report", state: "open", head: HEAD, standing: { at: iso(-1), head: HEAD, ...standing } } } });
const merge = (id: string, pr: string, b: object) => core.log.append({ stream: `task:${id}`, origin: "system", kind: "pr_merge", body: { taskId: id, pr: `${REPO}#${pr}`, at: iso(-30), ...b } as never });

await finished("t_notes", w("整理本周 mem 的发布说明", "Write this week's mem release notes"), "release-notes", w("发布说明写好了，按新功能、修复和文档分了三段。", "The release notes are written in three parts: features, fixes and docs."));
await finished("t_ready", "Graph export drops edge labels past 120 nodes when the layout is radial", "graph-export-labels", w("径向布局超过 120 个节点时也导出边标签；开了 PR #11064。", "Edge labels are exported past 120 nodes in the radial layout too. Opened PR #11064."), "11064");
looked("t_ready", "11064", { approvedBy: ["hawkingrei"], checks: { total: 10, passed: 10, failed: [], pending: [] }, merge: "clean" });
await finished("t_waits", w("桌面端：托盘菜单只显示当前空间的记忆，切换空间后要刷新", "Desktop: the tray menu shows only the open space's memories and refreshes after a switch"), "tray-space-scope", w("托盘菜单按当前空间过滤；开了 PR #11068。", "The tray menu filters by the open space. Opened PR #11068."), "11068");
looked("t_waits", "11068", { approvedBy: ["hawkingrei"], checks: { total: 10, passed: 7, failed: [], pending: ["mem-bazel", "mem-lint", "tide"] }, merge: "blocked" });
merge("t_waits", "11068", { state: "waiting", since: iso(-30), head: HEAD, via: "ducter" });
await finished("t_checks", "Thread search loses the cursor when a filter changes", "thread-search-cursor", w("筛选变化时保留游标；开了 PR #11070。", "The cursor is kept when a filter changes. Opened PR #11070."), "11070");
looked("t_checks", "11070", { approvedBy: ["hawkingrei"], checks: { total: 10, passed: 6, failed: [], pending: ["mem-bazel", "mem-lint", "tide"] }, merge: "blocked" });
await finished("t_stopped", w("graph_error_response 的测试偶发失败 #8826", "graph_error_response tests fail now and then #8826"), "graph-error-response-tests", w("共享的错误响应每个进程只初始化一次；开了 PR #10847。", "The shared error response is initialised once per process. Opened PR #10847."), "10847");
looked("t_stopped", "10847", { approvedBy: ["hawkingrei"], checks: { total: 10, passed: 9, failed: ["mem-bazel"], pending: [] }, merge: "blocked" });
merge("t_stopped", "10847", { state: "stopped", since: iso(-90), head: HEAD, refusal: { code: "pr_failing", facts: { pr: "#10847", checks: ["mem-bazel"] }, ways: [{ do: "ask" }, { do: "open", url: `https://github.com/${REPO}/pull/10847/checks` }] } });
await finished("t_elsewhere", w("安装页写清楚需要哪个 Bun", "The install page says which Bun it needs"), "install-page-bun", w("安装页写了需要的版本；开了 PR #11081。", "The install page names the version. Opened PR #11081."), "11081");
merge("t_elsewhere", "11081", { state: "merged", ref: HEAD, refusal: { code: "pr_merged_elsewhere", facts: { pr: "#11081", base: "release", saw: "main" }, ways: [{ do: "open", url: `https://github.com/${REPO}/pull/11081` }] } });

console.log(`[demo] D1159 refusals (${zh ? "zh" : "en"}) at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
