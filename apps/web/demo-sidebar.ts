// D966 (d): the web's and the phone's sidebar, from the author's Tasks on 2026-12-10 (research/308, as
// the Mac's authorSidebar fixture): an hourly Auto's rounds (folded into its one row), two waits on
// mem PRs, one task that needs the person, a group of their own 「Mem 发版」 with one task Ducter
// filed into it, pins, and a to-do. Never this machine's gh, oo or Mem (the waits look for a file that never comes).
//   DUCTER_PORT=7966 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh [DEMO_PAIR=1] bun apps/web/demo-sidebar.ts
// DEMO_TALK=1 adds a long conversation (D1128).
// DEMO_STATE: full (default) | focus (D1092: pinned groups with columns) | empty (no task yet: the sidebar's first words) | before (no sidebar.json,
// no group: the parts as they come)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { Bodies, Place } from "@ducter/protocol";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const dataDir = process.env.DUCTER_DATA_DIR!;
const state = process.env.DEMO_STATE ?? "full";
const persona = { id: "default", name: "Ducter", identity: "" };
const MIN = 60_000;
const HOUR = 60 * MIN;
const now = Date.now();
const iso = (ms: number) => new Date(now + ms).toISOString();

let shift = 0;
const clock = { now: () => Date.now() + shift, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms), clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
const seed = startCore({ dataDir, port: 0, push: false, persona, ooSource: noOo, clock });
seed.setRunner(stubRunner(seed));
seed.setPartner({ onTrigger() {} });
const log = seed.log;
const tick = () => Bun.sleep(40); // the Log writes after a beat, at the clock as it stands then
const mem: Place = { kind: "repo", device: "local", repoPath: "/Users/weyl/dev/nowledge-mem", baseBranch: "main" };
const report = (id: string, r: Omit<Bodies["report"], "taskId" | "questions"> & { questions?: Bodies["report"]["questions"] }) => log.append({ stream: `task:${id}`, origin: "task", kind: "report", body: { taskId: id, questions: [], ...r } });
async function open(id: string, title: string, project: string, place: Place, agoMs: number) {
  shift = -agoMs - 40 * MIN;
  await tick();
  log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project, place, harness: "claude-code", model: "opus", brief: title } });
  seed.tasks.setState(id, "working", "hot");
  shift = -agoMs;
  await tick();
}
async function done(id: string, title: string, project: string, place: Place, agoMs: number, said: string) {
  await open(id, title, project, place, agoMs);
  report(id, { state: "done", summary: said, evidence: [] });
  seed.tasks.setState(id, "done", "parked");
  await tick();
  shift = 0;
}

if (state !== "empty") {
  // ---- the hourly review Auto: a routine whose rounds are tasks (folded into the Auto's one row) ----
  const REVIEW = w("nowledge-co 自动 PR 评审", "nowledge-co automatic PR review");
  shift = -240 * HOUR;
  log.append({ stream: "routine:rt_review", origin: "system", kind: "routine", body: { routineId: "rt_review", name: REVIEW, trigger: { kind: "time", every: "hours", hours: 1, time: "00:51", zone: "world", tz: "Asia/Shanghai" }, triggerWords: w("每小时 51 分", "Every hour at :51"), brief: "Review the open nowledge-co PRs that ask for me.", reports: "on_change", effect: "read_only", budget: { monthTokens: 20_000_000 }, state: "active", createdAt: iso(-240 * HOUR), reviewAt: iso(20 * 24 * HOUR) } });
  for (let i = 0; i < 8; i++) {
    const t = `r${String(i).padStart(2, "0")}`;
    const ago = i * HOUR + 20 * MIN;
    const at = new Date(now - ago);
    await done(t, w(`12月${at.getDate()}日 ${String(at.getHours()).padStart(2, "0")}:51的nowledge-co 自动 PR 评审`, `${REVIEW}, ${at.getHours()}:51`), "", { kind: "none" }, ago, w("本轮看了 3 个开着的 PR：#13190 的 CI 全过，已经批准；#13188 还在等 Tide；#13175 和 #13151 重复，建议关掉一个。", "Looked at 3 open PRs: #13190 is green and approved; #13188 waits for Tide; #13175 duplicates #13151, close one."));
    log.append({ stream: "routine:rt_review", origin: "system", kind: "routine_run", body: { routineId: "rt_review", runId: `rr${i}`, scheduledFor: iso(-ago), state: "done", taskId: t } });
  }

  // ---- the rest of the day, in no project ----
  await done("s1", w("Siwei 在 #release：再发一个 rc 一切 OK 就 GA 版本应该是 134 ，新的 release notes 要写清楚", "Siwei in #release: one more rc, then GA if all is well; it should be 134, with clear release notes"), "", { kind: "none" }, 3 * HOUR, w("rc 0.10.134-rc.2 已经打好 tag，release notes 草稿在 #release 里。", "rc 0.10.134-rc.2 is tagged; the release-notes draft is in #release."));
  await done("s2", w("“Mem release”准备好了吗", "Is “Mem release” ready"), "", { kind: "none" }, 4 * HOUR, w("在 Macbook Pro M3 上缺 xcodebuild 的签名身份，其余都齐了。", "The Macbook Pro M3 lacks xcodebuild's signing identity; everything else is there."));
  await done("s3", w("修好「Mem release」的文件", "Fix the “Mem release” file"), "", { kind: "none" }, 5 * HOUR, w("改好了 auto/mem-release.md 的两处步骤，PR 已经开了。", "Fixed two steps in auto/mem-release.md; the PR is open."));
  await done("s4", w("研究一次提示连接所有本地 AI 的可行性", "Can one prompt connect every local AI"), "", { kind: "none" }, 6 * HOUR, w("写完了调研，结论是可以做，但需要每个客户端各自的 MCP 配置路径。", "The study is written: it can be done, given each client's own MCP config path."));
  await done("s7", w("调研 agent 接入 X、Reddit、HN 的正规方式", "How agents read X, Reddit and HN properly"), "", { kind: "none" }, 7 * HOUR, w("X 的 API 要付费档，Reddit 和 HN 可以用公开接口。", "X's API needs a paid tier; Reddit and HN have public ones."));
  await done("s8", w("给 Mem 0.10.134 写发版说明", "Write the release notes for Mem 0.10.134"), "", { kind: "none" }, 35 * MIN, w("发版说明写好了，放在 #release 的草稿里。", "The release notes are written, as a draft in #release."));

  // ---- mem ----
  await open("m1", w("Connect every local AI tool from one pasted prompt", "Connect every local AI tool from one pasted prompt"), "mem", { ...mem, branch: "ducter/connect-all" }, 2 * MIN);
  report("m1", {
    state: "needs_input",
    evidence: [],
    summary: w("Claude Code、Codex 和 Cursor 都接上了，差 Windsurf。", "Claude Code, Codex and Cursor are connected; Windsurf is left."),
    questions: [{ id: "q1", text: w("Windsurf 的配置写到全局还是只写这个项目？", "Write Windsurf's config globally, or for this project only?"), blocking: true, default: w("只写这个项目。", "This project only."), reversible: true }],
  });
  seed.tasks.setState("m1", "needs_you", "hot");
  await tick();
  await open("m2", w("跟进 Mem #13193 复审与 Tide 自动合并", "Follow Mem #13193's re-review and Tide's merge"), "mem", { ...mem, branch: "ducter/13193" }, 10 * MIN);
  report("m2", { state: "blocked", summary: w("在等 Tide 合并，CI 都过了。", "Waiting for Tide to merge; CI is green."), evidence: [] });
  seed.work.waiters.arm({ reason: w("Tide 合并 #13193", "Tide merges #13193"), taskId: "m2", check: { argv: ["test", "-f", join(dataDir, "merged-13193")], succeedWhen: { exitCode: 0 } }, everyMs: 5 * MIN, until: iso(6 * HOUR) });
  seed.tasks.setState("m2", "blocked", "parked");
  await tick();
  await open("m3", w("跟进 Mem #13118 的 Threads 菜单评审与自动合并", "Follow Mem #13118's Threads menu review and merge"), "mem", { ...mem, branch: "ducter/13118" }, 30 * MIN);
  report("m3", { state: "blocked", summary: w("在等 Weizhen 看。", "Waiting for Weizhen to look."), evidence: [] });
  seed.work.waiters.arm({ reason: w("Weizhen 评审 #13118", "Weizhen reviews #13118"), taskId: "m3", check: { argv: ["test", "-f", join(dataDir, "reviewed-13118")], succeedWhen: { exitCode: 0 } }, everyMs: 10 * MIN, until: iso(24 * HOUR) });
  seed.tasks.setState("m3", "blocked", "parked");
  await tick();
  await open("m8", w("把 Mem 的 Bridge 设置页对齐新设计", "Align Mem's Bridge settings page with the new design"), "mem", { ...mem, branch: "ducter/bridge-settings" }, 6 * MIN);
  await done("m4", w("用 Opus 研究与设计 Nowledge Mem 2026 Wrapped", "Research and design Nowledge Mem's 2026 Wrapped with Opus"), "mem", { ...mem, branch: "ducter/wrapped" }, 8 * HOUR, w("设计稿和成本核算都在 PR 里。", "The design and its cost estimate are in the PR."));
  await done("m5", w("重做 Wrapped 年度洞察与桌面设计，核算落地成本", "Redo Wrapped's year insights and desktop design, with the cost to ship"), "mem", { ...mem, branch: "ducter/wrapped-2" }, 9 * HOUR, w("做完了。", "Done."));
  await done("m7", w("窄侧栏下更新提示被遮挡（#11564）", "The update notice is hidden under a narrow sidebar (#11564)"), "mem", { ...mem, branch: "ducter/11564" }, 11 * HOUR, w("修好了，PR #11580 已合并。", "Fixed; PR #11580 is merged."));

  // ---- hawdb on the home server ----
  await open("h1", w("把 tokio 升到 1.42", "Upgrade tokio to 1.42"), "hawdb", { kind: "repo", device: "local", repoPath: "/Users/weyl/dev/hawdb", branch: "ducter/tokio-1.42", baseBranch: "main" }, 40 * MIN);
  shift = 0;

  if (state === "full") {
    // Their own group 「Mem 发版」 (made by hand), then Ducter files tonight's release notes into it.
    await seed.taskGroups.frame({ t: "task_group", op: "make", name: w("Mem 发版", "Mem release"), taskIds: ["s2", "s3"] });
    seed.taskGroups.join("default", w("Mem 发版", "Mem release"), ["s8"], "partner");
  }
}

// D1092: DEMO_STATE=focus: the author's December talk as a pinned group of four, a post, and one task alone.
if (state === "focus") {
  const talk: Place = { kind: "folder", device: "local", path: "/Users/weyl/projects/talk" };
  const ev = (id: string, b: Omit<Bodies["task_event"], "taskId">) => log.append({ stream: `task:${id}`, origin: "task", kind: "task_event", body: { taskId: id, ...b } });
  const turn = async (id: string, said: string, files: string[], back: string) => {
    log.append({ stream: `task:${id}`, origin: "user", kind: "user_msg", body: { text: said, taskId: id } as Bodies["user_msg"] });
    for (const f of files) ev(id, { role: "tool", tool: { name: "Edit", input: { file_path: `/Users/weyl/projects/talk/${f}` }, output: "ok", ok: true } });
    ev(id, { role: "assistant", text: back });
    await tick();
  };
  await done("t3", w("准备问答环节", "Prepare the Q&A"), "talk", talk, 26 * HOUR, w("整理了 9 个可能被问到的问题，每个配一段一分钟以内的回答。", "Nine likely questions, each with an answer under a minute."));
  await done("t4", w("画封面图", "Draw the cover"), "talk", talk, 27 * HOUR, w("封面定稿了，用的是黏土人物那一版。", "The cover is final: the clay character version."));
  await done("p1", w("介绍文章的中文初稿", "The post's Chinese draft"), "", { kind: "none" }, 40 * HOUR, w("中文初稿写完了，2400 字。", "The Chinese draft is done, 2,400 characters."));
  await done("p2", w("介绍文章的英文版", "The post in English"), "", { kind: "none" }, 30 * HOUR, w("英文版写完了。", "The English version is done."));
  await open("t1", w("写大会分享的讲稿和幻灯片", "Write the talk's script and slides"), "talk", talk, 12 * MIN);
  await turn("t1", w("先列个提纲，20 分钟以内，听众是写代码的人。", "Outline first: under 20 minutes, for people who write code."), ["outline.md"], w("提纲列好了，一共五段：早上的十个会话、注意力花在了哪里、交出去要放心得下、现场演示、问答。每段 4 分钟左右。", "The outline has five parts: ten sessions in the morning, where attention goes, handing work over with trust, the live demo, questions. About 4 minutes each."));
  await turn("t1", w("第三页太像产品介绍了，先讲听众的处境：开着十个会话，不知道该看哪个。", "Page three reads like a product pitch. Start from the audience: ten sessions open, no idea which to look at."), ["slides/03.md", "slides/05.md"], w("第三页改好了。开头是一个人早上打开电脑，十个会话都停着，得一个个点进去，才知道哪个在等人。产品名挪到了第五页才出现。\n\n接着在对第四页的时间，现在整场念下来大约 23 分钟，超了 3 分钟。", "Page three is redone: someone opens their laptop in the morning, ten sessions stopped, and has to open each to learn which one is waiting. The product's name now first appears on page five.\n\nTiming page four next: a full read is about 23 minutes, 3 over."));
  await open("t2", w("准备现场演示", "Prepare the live demo"), "talk", talk, 5 * MIN);
  await turn("t2", w("演示要在别人的网络上跑，先试试会不会卡。", "The demo runs on someone else's network. See whether it stalls."), ["demo/script.md"], w("演示脚本能从头跑到尾，三遍分别用了 4 分 10 秒、4 分 32 秒和 6 分 05 秒。第三遍慢在会场那种网速下，第一次连接就等了 40 多秒。\n\n我建议主讲用录屏，现场只跑最后一步，这样网络不好也不会冷场。", "The script runs end to end: 4:10, 4:32 and 6:05. The third was at the venue's network speed, where the first connection alone took over 40 seconds.\n\nI suggest a recording for the main part and only the last step live."));
  report("t2", { state: "needs_input", evidence: [], summary: w("演示脚本能从头跑到尾，第三遍慢在会场那种网速下。", "The demo script runs end to end; the third run was slow at the venue's network speed."), questions: [{ id: "q1", text: w("演示用录屏，还是全程现场跑？", "Show a recording, or run it all live?"), blocking: true, default: w("用录屏，最后一步现场做。", "A recording, with the last step live."), reversible: true }] });
  seed.tasks.setState("t2", "needs_you", "hot");
  await open("f1", w("专注视图", "The Focus view"), "ducter", { ...mem, repoPath: "/Users/weyl/dev/ducter", branch: "ducter/focus-view" }, 6 * MIN);
  await open("x1", w("旧的开场白", "The old opening"), "talk", talk, 50 * HOUR);
  seed.tasks.setState("x1", "dropped", "parked");
  shift = 0;
  await seed.taskGroups.frame({ t: "task_group", op: "make", name: w("12 月大会分享", "December talk"), taskIds: ["t1", "t2", "t3", "t4"] });
  await seed.taskGroups.frame({ t: "task_group", op: "make", name: w("介绍文章", "The post"), taskIds: ["p1", "p2"] });
}

// D1128: DEMO_TALK=1: a conversation several screens long, to scroll up in, and in the focus state a task as long.
if (process.env.DEMO_TALK) {
  for (let i = 1; i <= 12; i++) {
    log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w(`第 ${i} 件：先把关键设计和改动前后都看一遍，再决定下一步怎么走。`, `Item ${i}: read the key design and the before and after first, then decide the next step.`) } as Bodies["user_msg"] });
    log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w(`第 ${i} 件看完了。改动集中在两处：开工前先看本地有没有代码，断线后接着等同一次下载。测试都过了，剩下的是在真机上走一遍，我接着做。`, `Item ${i} is read. The change sits in two places: look for the code on this computer first, and wait on the same download after a drop. The tests pass; a run on a real machine is left, and I'm on it.`) } as Bodies["ai_msg"] });
    if (state === "focus") {
      log.append({ stream: "task:t1", origin: "user", kind: "user_msg", body: { text: w(`第 ${i} 页再顺一遍。`, `Go over page ${i} once more.`), taskId: "t1" } as Bodies["user_msg"] });
      log.append({ stream: "task:t1", origin: "task", kind: "task_event", body: { taskId: "t1", role: "assistant", text: w(`第 ${i} 页顺好了：先说听众的处境，再说做法，最后留一句话给下一页。这一页现在念下来 50 秒左右。`, `Page ${i} is done: the audience's situation first, then the approach, and one line that leads into the next page. It now reads in about 50 seconds.`) } });
    }
    await tick();
  }
}
const focusGroups = state === "focus" ? seed.taskGroups.list().map((g) => ({ id: g.id, name: g.name })) : [];

await Bun.sleep(150);
await seed.stop();

// The Auto's id comes from the migration on start: a core in between makes it, then the sidebar names it.
const mid = startCore({ dataDir, persona, push: false, ooSource: noOo });
mid.setRunner(stubRunner(mid));
mid.setPartner({ onTrigger() {} });
mid.keeps?.sync();
const auto = mid.keeps?.all().find((k) => k.from.kind === "routine")?.keepId;
await Bun.sleep(150);
await mid.stop();
if (state === "full")
  writeFileSync(
    join(dataDir, "sidebar.json"),
    JSON.stringify({
      pins: [{ kind: "task", id: "s1" }, ...(auto ? [{ kind: "keep", id: auto }] : [])],
      order: {},
      folded: [],
      todos: [{ id: "td1", text: w("回 Dylan 关于 Bridge 命名的邮件", "Answer Dylan's mail about Bridge's name"), at: iso(-HOUR) }],
    }),
  );

if (state === "focus") {
  const [g1, g2] = [w("12 月大会分享", "December talk"), w("介绍文章", "The post")].map((n) => focusGroups.find((g) => g.name === n)!.id);
  writeFileSync(join(dataDir, "sidebar.json"), JSON.stringify({ pins: [{ kind: "group", id: g1 }, { kind: "group", id: g2 }, { kind: "task", id: "f1" }], order: {}, folded: [], todos: [], layouts: { [g1!]: [["t1", "t4"], ["t2"], ["t3"]] } }));
}

const core = startCore({ dataDir, persona, push: false, ooSource: noOo, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
console.log(`[demo] sidebar demo (${state}, ${zh ? "zh" : "en"}) at http://127.0.0.1:${core.port}/app#onhand/full (data: ${dataDir})`);
// DEMO_PAIR=1: the iOS app pairs to this core (xcrun simctl launch booted co.nowledge.ducter.ios -pairLink …).
if (process.env.DEMO_PAIR) {
  const pair = await core.devicesView.pairCode();
  console.log(`[demo] pair: http://127.0.0.1:${core.port}/pair#c=${pair.code}`);
}
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
