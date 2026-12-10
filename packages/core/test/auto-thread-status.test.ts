// D-PENDING-STATUSPOST: an Auto's run keeps one status post in its thread and edits it in place.
//
// hel, 2026-12-09 → 12-10, mem-release's 0.10.135 run (task dvi3a8f4, #release thread
// 1796824006.942249; research/314 D7): 88 posts from the run, 71 of them its own inbox_reply and
// most of those progress (「135 RC1 还在预检……」, 「两项预检已过……还在跑」); a colleague:
// 「你的 ducter 太可怕了，消息一串」. Replayed here with the fake Slack: where it stands edits one
// post; a new post is only an ask, an answer to someone's word, a milestone or the outcome.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, Helper, LogEvent } from "@ducter/protocol";
import { createChannelBind, type ChannelBind } from "../src/channel-bind.ts";
import { createChannelDoor, type ChannelDoor } from "../src/channel-door.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { channelRig, waitFor } from "./channels-rig.ts";

const RELEASE = "C0RELEASE";
const CHANNELS_MD = `| Channel | Channel id | Feeds inbox | Auto |
|---|---|---|---|
| #release | \`${RELEASE}\` | \`mem-release\` | \`auto/mem-release.md\` |
`;
const ASKER = "USIWEI001";
const TASK = "t_rel135";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

type Rig = ReturnType<typeof channelRig>;

function setup(o: { rig?: Rig; canEdit?: boolean } = {}) {
  const rig = o.rig ?? channelRig({ slackChannels: { [RELEASE]: "release" }, slackNames: { [ASKER]: "Siwei" } });
  const helper: Helper = { id: "h_rel", name: "mem-release", about: "Cut a Nowledge Mem release: plan, an approver's ok, rc, verify, GA.", brief: "Each request in #release is one release.", persona: "default", agentId: "a1", state: "on", createdAt: "2026-12-08T00:00:00Z", mem: "ready" };
  const told: { taskId: string; text: string }[] = [];
  const handoffs: Handoffs = createHandoffs({ log: rig.log, helper: (id) => (id === helper.id ? helper : undefined), now: () => rig.clock.now() });
  let bind: ChannelBind | undefined;
  const door: ChannelDoor = createChannelDoor({
    log: rig.log,
    now: () => rig.clock.now(),
    lang: () => "zh",
    helper: (id) => (id === helper.id ? helper : undefined),
    runner: () => ({ openTask: async () => ({ taskId: TASK }) }),
    handoffs: () => handoffs,
    post: (id, text) => bind!.reply(id, text),
    status: (id, run, text) => bind!.status(id, run, text),
    owner: () => "wey-gu",
    zone: () => "Asia/Shanghai",
    setTimer: (fn, ms) => rig.clock.setTimeout(fn, ms),
    clearTimer: (h) => rig.clock.clearTimeout(h),
  });
  bind = createChannelBind({
    dataDir: rig.dir,
    log: rig.log,
    now: () => 1_700_000_000_000,
    lang: () => "zh",
    handoffs,
    local: (inbox) => (inbox === "mem-release" ? { helper: helper.id, title: "mem-release", owner: "wey-gu", about: helper.about } : undefined),
    tellTask: async (taskId, text) => (told.push({ taskId, text }), true),
    atWork: () => true,
    post: (chat, text, thread, as) => rig.hub.postAs("slack", chat, text, thread, as),
    canEdit: () => o.canEdit !== false && rig.hub.canEdit("slack"),
    edit: (chat, id, text, as) => rig.hub.editAs("slack", chat, id, text, as),
    chatName: (chat) => rig.hub.chatName("slack", chat),
    judge: async () => "work",
    door,
  });
  bind.load({ repo: "nowledge-co/flow", commit: "abc123", channels: CHANNELS_MD, autos: [] });
  rig.hub.setBinding(bind);
  if (!o.rig) stops.push(() => rig.stop());
  stops.push(() => door.stop());
  const posts = () => rig.sl.sent("chat.postMessage").filter((p) => p.channel === RELEASE);
  const edits = () => rig.sl.sent("chat.update").filter((p) => p.channel === RELEASE);
  const report = (state: Bodies["report"]["state"], summary: string, more: Partial<Bodies["report"]> = {}) =>
    rig.log.append({ stream: `task:${TASK}`, origin: "task", kind: "report", body: { taskId: TASK, state, summary, questions: [], evidence: [], ...more } } as never) as LogEvent<"report">;
  const state = (attention: string, residency: string) => rig.log.append({ stream: `task:${TASK}`, origin: "system", kind: "task_state", body: { taskId: TASK, attention, residency } } as never);
  return { rig, door, bind: bind!, told, posts, edits, report, state };
}

const settle = () => new Promise((r) => setTimeout(r, 60));

/** 13:46 the ask in #release; the run takes it and its first word is posted (the status post). */
async function asked(s: ReturnType<typeof setup>) {
  await s.rig.linked("slack");
  const root = s.rig.sl.inChannel(ASKER, "<@UBOT> 再发一个 rc 一切 OK 就 GA 版本应该是 135", {}, RELEASE);
  await waitFor(() => s.posts().length === 1);
  s.state("working", "hot");
  return { root, status: s.rig.sl.lastTs() };
}

test("0.10.135's thread: where the run stands edits one post; asks, answers, milestones and the outcome are new posts", async () => {
  const s = setup();
  const { root, status } = await asked(s);
  expect(s.posts()[0]!.text).toBe("我是 wey-gu 的 mem-release，这件我接了：「再发一个 rc 一切 OK 就 GA 版本应该是 135」");

  // 23:32 / 00:11 / 00:41: the run's progress through inbox_reply (status) and its reports: no new post.
  expect(await s.door.reply(TASK, "135 RC1 还在预检。仓库预检已过，发布预检正在编译 Rust。", "status")).toBe(true);
  await waitFor(() => s.edits().length === 1);
  s.report("progress", "0.10.135 RC1 的两项预检都过了。桌面构建 macOS Intel 已过，其余还在跑。");
  s.report("progress", "两项预检已过，只剩 Linux 在跑：https://github.com/wey-gu/mem-releases/actions/runs/48368166505");
  await waitFor(() => s.edits().length === 3);
  expect(s.posts()).toHaveLength(1);
  // Every edit is of the first post, and says where it stands now, its links, and when.
  for (const e of s.edits()) expect(e.ts).toBe(status);
  const last = s.edits().at(-1)!.text as string;
  expect(last.split("\n")[0]).toBe(s.posts()[0]!.text);
  expect(last).toContain("现在：两项预检已过，只剩 Linux 在跑");
  expect(last).toContain("链接：\nhttps://github.com/wey-gu/mem-releases/actions/runs/48368166505");
  expect(last).toMatch(/（\d\d:\d\d 更新）$/);

  // 01:01 a question asked of someone in the thread: a new post, and the status post waits on it.
  expect(await s.door.reply(TASK, "能请 CI 值班同事在 7c263f4f 上补跑 Web 和 Shell 两组 E2E 吗？", "ask")).toBe(true);
  await waitFor(() => s.posts().length === 2);
  await waitFor(() => (s.edits().at(-1)!.text as string).includes("在等：回复：能请 CI 值班同事"));

  // An "answer" when nobody said anything since its last post answers no one: the status post.
  expect(await s.door.reply(TASK, "Prow 最近 100 条里没有这个提交的 E2E 记录。", "answer")).toBe(true);
  await settle();
  expect(s.posts()).toHaveLength(2);
  expect(s.edits().at(-1)!.text).toContain("现在：Prow 最近 100 条里没有这个提交的 E2E 记录。");

  // 01:02 the asker answers in the thread; the run's answer to that word is a new post.
  s.rig.sl.inChannel(ASKER, "以我的意愿为准吧", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 1);
  expect(await s.door.reply(TASK, "收到你同意这次豁免。规则要求先写入，我先暂停打标签。", "answer")).toBe(true);
  await waitFor(() => s.posts().length === 3);

  // A stop with nothing asked of a person (the PR is open, Tide is watched): the status post.
  s.report("blocked", "#13211 仍未合入 main，Tide 合并监看继续生效。");
  await settle();
  expect(s.posts()).toHaveLength(3);
  expect(s.edits().at(-1)!.text).toContain("在等：#13211 仍未合入 main");

  // Ducter's own line that the rules changed: the status post, not a fourth 「规则改了」.
  expect(await s.door.say(TASK, { kind: "rulesChanged", what: ["release/policy.md"] })).toBe(true);
  await settle();
  expect(s.posts()).toHaveLength(3);
  expect(s.edits().at(-1)!.text).toContain("现在：规则改了：release/policy.md，这次运行接着用新的。");

  // A milestone the model marks is a new post (D974), and the status post's step.
  const RC2 = "0.10.135 RC2 四个标签已推送并核对，构建已启动。";
  s.report("progress", RC2, { milestone: true });
  await waitFor(() => s.posts().length === 4);
  expect(s.posts().at(-1)).toMatchObject({ thread_ts: root, text: RC2 });

  // Done: the status post says it is done. (The outcome as a post follows D939: said unless the run
  // already answered in the thread since the last word there, as it did at 01:02.)
  s.report("done", "0.10.135 已公开：https://github.com/wey-gu/mem-releases/releases/tag/v0.10.135");
  await waitFor(() => (s.edits().at(-1)!.text as string).includes("做完了：0.10.135 已公开"));
  expect(s.edits().at(-1)!.text).toContain("https://github.com/wey-gu/mem-releases/releases/tag/v0.10.135");
  expect(s.posts()).toHaveLength(4);
  for (const e of s.edits()) expect(e.ts).toBe(status);
});

test("a restart edits the same status post: never a second one for the run", async () => {
  const first = setup();
  const { status } = await asked(first);
  expect(await first.door.reply(TASK, "135 RC1 还在预检。", "status")).toBe(true);
  await waitFor(() => first.edits().length === 1);
  first.door.stop();

  // The home restarts: a new binding reads its file, a new door its Log.
  const again = setup({ rig: first.rig });
  expect(await again.door.reply(TASK, "两项预检都过了。", "status")).toBe(true);
  await waitFor(() => again.edits().length === 2);
  expect(again.posts()).toHaveLength(1);
  expect(again.edits().at(-1)!.ts).toBe(status);
});

test("updates at once go one at a time: one status post for a run that had none", async () => {
  const s = setup();
  await asked(s);
  const at = s.door.taskOf(TASK)!.messageId;
  const before = s.posts().length;
  // A second run in the same thread (a follow-up's own task) with no post yet: three updates at once.
  const got = await Promise.all([s.bind.status(at, "t_next", "预检中。"), s.bind.status(at, "t_next", "预检过了。"), s.bind.status(at, "t_next", "打标签。")]);
  expect(got).toEqual(["posted", "edited", "edited"]);
  expect(s.posts().length - before).toBe(1);
});

test("a chat app that can't edit: where it stands is posted as before, plain progress is not", async () => {
  const s = setup({ canEdit: false });
  await asked(s);
  expect(await s.door.reply(TASK, "135 RC1 还在预检。", "status")).toBe(true);
  await waitFor(() => s.posts().length === 2);
  s.report("progress", "两项预检都过了。");
  await settle();
  expect(s.posts()).toHaveLength(2);
  expect(s.edits()).toHaveLength(0);
});

// D-PENDING-QUIETWAIT: what the run asked in its thread is state its own timer reads (quiet-wait.ts).
test("a run that asked someone in its thread waits on a person until a word there answers it", async () => {
  const s = setup();
  const { root } = await asked(s);
  expect(s.door.asksPerson(TASK)).toBe(false);
  // 18:07 the run asks; then says where it stands: it still waits on the person.
  expect(await s.door.reply(TASK, "134 rc1 暂停了。请确认是否修好 HawDB 固定版本后再切一个 RC？", "ask")).toBe(true);
  expect(s.door.asksPerson(TASK)).toBe(true);
  expect(await s.door.reply(TASK, "Docker 构建已取消，等待原线程回复。", "status")).toBe(true);
  expect(s.door.asksPerson(TASK)).toBe(true);
  // A word said to someone else answers nothing.
  s.rig.sl.inChannel(ASKER, "<@UOTHER1> 明早看一下", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 1);
  expect(s.door.asksPerson(TASK)).toBe(true);
  // 22:05 the asker answers in the thread: the wait on them is over.
  s.rig.sl.inChannel(ASKER, "能修一下么？", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 2);
  expect(s.door.asksPerson(TASK)).toBe(false);
  // A question the task reports (needs_input) is relayed there as an ask too.
  s.report("needs_input", "要按 0.10.135 接续吗？", { questions: [{ id: "q2", text: "要按现行规程用 0.10.135 接续吗？" }] });
  await waitFor(() => s.door.asksPerson(TASK));
});
