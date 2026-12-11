// D974: an Auto's run says its state in its thread, and every word there gets an answer.
//
// hel, 2026-12-10, mem-release (task dvi3a8f4 on the worker Mac "Macbook Pro M3", #release thread
// 1796824006.942249), replayed with the fake Slack and the fake clock:
//   07:43:36 the run posted its GA plan and waited for the approver's OK;
//   07:44:28 the approver reacted :ok:; the run took it and started publishing, but every report after
//            it (the approval in effect, the site deploying, the promotion started, desktop and Docker
//            promoted) went only to the owner's Ducter: in the thread the OK looked ignored;
//   07:51    the Mac stopped answering; 07:58:28 the approver asked 「在 GA 流程了么？」 and heard nothing.
// The model writes every word (its report); code guarantees the line goes out.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, Helper, LogEvent } from "@ducter/protocol";
import { createChannelBind, type ChannelBind } from "../src/channel-bind.ts";
import { ANSWER_ASK_MS, ANSWER_SAY_MS, createChannelDoor, DOWN_AFTER_MS, type ChannelDoor } from "../src/channel-door.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { channelRig, waitFor } from "./channels-rig.ts";

const RELEASE = "C0RELEASE";
const CHANNELS_MD = `| Channel | Channel id | Feeds inbox | Auto |
|---|---|---|---|
| #release | \`${RELEASE}\` | \`mem-release\` | \`auto/mem-release.md\` |
`;
const COLLEAGUE = "UKAI00001";
const APPROVER = "ULIN00001";
const TASK = "t_rel1";
const ZONE = "Asia/Singapore";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function setup(o: { reachable?: boolean } = {}) {
  const rig = channelRig({ slackChannels: { [RELEASE]: "release" }, slackNames: { [COLLEAGUE]: "Kai", [APPROVER]: "Lin" } });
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
    owner: () => "wey-gu",
    computer: () => "Macbook Pro M3",
    ...(o.reachable !== undefined ? { reachable: () => o.reachable } : {}),
    zone: () => ZONE,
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
    chatName: (chat) => rig.hub.chatName("slack", chat),
    judge: async () => "work",
    door,
  });
  bind.load({ repo: "nowledge-co/flow", commit: "abc123", channels: CHANNELS_MD, autos: [] });
  rig.hub.setBinding(bind);
  stops.push(() => rig.stop(), () => door.stop());
  const posts = () => rig.sl.sent("chat.postMessage").filter((p) => p.channel === RELEASE);
  const report = (state: Bodies["report"]["state"], summary: string, more: Partial<Bodies["report"]> = {}) =>
    rig.log.append({ stream: `task:${TASK}`, origin: "task", kind: "report", body: { taskId: TASK, state, summary, questions: [], evidence: [], ...more } } as never) as LogEvent<"report">;
  const state = (attention: string, residency: string, more: Record<string, unknown> = {}) =>
    rig.log.append({ stream: `task:${TASK}`, origin: "system", kind: "task_state", body: { taskId: TASK, attention, residency, ...more } } as never);
  return { rig, door, told, posts, report, state };
}

const settle = () => new Promise((r) => setTimeout(r, 60));
const hm = (ts: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONE }).format(new Date(ts));

/** The run as it stood at 07:43:36: asked in #release, its plan posted by the task itself (inbox_reply). */
async function planPosted(s: ReturnType<typeof setup>) {
  await s.rig.linked("slack");
  const root = s.rig.sl.inChannel(COLLEAGUE, "<@UBOT> 再发一个 rc，一切 OK 就 GA", {}, RELEASE);
  await waitFor(() => s.posts().length === 1);
  s.state("working", "hot");
  expect(await s.door.reply(TASK, "0.10.135 RC2 验收通过，准备 GA。五步 GA 计划如下……请在这条上点 :ok:")).toBe(true);
  await waitFor(() => s.posts().length === 2);
  return root;
}

test("hel 07:44: the approver's OK is answered in the thread by the run's next report, milestones are said, other progress is not", async () => {
  const s = setup();
  const root = await planPosted(s);

  // 07:44:28 the approver reacts :ok: on the plan: it reaches the run as a word in its thread.
  s.rig.sl.reacts(APPROVER, RELEASE, s.rig.sl.lastTs(), "ok");
  await waitFor(() => s.told.length === 1);
  // 07:45:29 the run's report after it (it said nothing in the thread itself): said there, its own words.
  const APPROVED = "Siwei 的 GA 批准已生效。网站发布说明已合并，部署已启动。";
  s.report("progress", APPROVED);
  await waitFor(() => s.posts().length === 3);
  expect(s.posts().at(-1)).toMatchObject({ thread_ts: root, text: APPROVED });

  // The next progress (no word since, not a milestone) stays with the owner: never a chatter of every report.
  s.report("progress", "等候网站发布说明部署完成");
  await settle();
  expect(s.posts()).toHaveLength(3);

  // 08:02 / 08:14: each step of the plan the task marks a milestone is said, once.
  const PROMOTED = "0.10.135 桌面下载和 Docker 已晋升为正式版；RPM 和移动端正在发布。";
  s.report("progress", "GA 晋升流程已启动。", { milestone: true });
  await waitFor(() => s.posts().length === 4);
  s.report("progress", PROMOTED, { milestone: true });
  await waitFor(() => s.posts().length === 5);
  expect(s.posts().at(-1)).toMatchObject({ thread_ts: root, text: PROMOTED });
  s.report("progress", PROMOTED, { milestone: true });
  await settle();
  expect(s.posts()).toHaveLength(5);

  // A word said to someone else asks the run nothing: no report is owed to it.
  s.rig.sl.inChannel(COLLEAGUE, "<@UOTHER1> 网站我看了，没问题", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 2);
  s.report("progress", "等候移动端发布");
  await settle();
  expect(s.posts()).toHaveLength(5);

  // Done is said as before (D939).
  s.report("done", "0.10.135 已正式发布。");
  await waitFor(() => s.posts().length === 6);
  expect(s.posts().at(-1)!.text).toBe("0.10.135 已正式发布。");
  await settle();
});

test("hel 07:58: a question while the run's computer can't start it hears one honest line and the last report; the run's next report answers it", async () => {
  const s = setup();
  const root = await planPosted(s);
  const LAST = "Siwei 的 GA 批准已生效。网站发布说明已合并，部署已启动。";
  const last = s.report("progress", LAST);
  await settle();
  const before = s.posts().length;

  // 07:51 the Mac stops answering; 07:54 a wait fires and the runner tries to bring the session up.
  s.state("blocked", "parked");
  s.rig.clock.advance(3 * 60_000);
  s.state("working", "provisioning");

  // 07:58:28 the approver asks in the thread.
  s.rig.sl.inChannel(APPROVER, "在 GA 流程了么？", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 1);
  s.rig.clock.advance(DOWN_AFTER_MS - 1000);
  await settle();
  expect(s.posts()).toHaveLength(before);

  // About a minute on and still no session: one honest line, with the last report as the answer.
  s.rig.clock.advance(2000);
  await waitFor(() => s.posts().length === before + 1);
  expect(s.posts().at(-1)).toMatchObject({ thread_ts: root, text: `我在 Macbook Pro M3 上跑，它现在没响应；它一醒我就接着，你刚问的我记着。\n${LAST}（上次 ${hm(last.ts)}）` });

  // 08:00:37, 08:01:27: the starts that time out say nothing more (once per outage, not per retry).
  s.state("failed", "parked", { reason: "没能接着做", cant: { why: "other", computer: "Macbook Pro M3", what: "Codex", resume: true } });
  s.state("blocked", "parked");
  s.state("failed", "parked", { reason: "没能接着做", cant: { why: "other", computer: "Macbook Pro M3", what: "Codex", resume: true } });
  await settle();
  expect(s.posts()).toHaveLength(before + 1);

  // D992: a second question (or a reaction) in the same outage doesn't repeat the report the
  // thread already shows (hel 2026-12-11: four touches, the same line four times).
  s.rig.sl.inChannel(APPROVER, "现在到哪一步了？", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 2);
  s.rig.clock.advance(DOWN_AFTER_MS + 1000);
  await settle();
  s.rig.sl.inChannel(APPROVER, "确认 go ga", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 3);
  s.rig.clock.advance(DOWN_AFTER_MS + 1000);
  await settle();
  expect(s.posts()).toHaveLength(before + 1);

  // 08:01:40 the session comes up; its report answers the questions in the thread.
  s.state("working", "hot");
  const NOW = "在 GA 流程中：发布说明已上线，RC2 晋升 GA 的流程已启动。";
  s.report("progress", NOW);
  await waitFor(() => s.posts().length === before + 2);
  expect(s.posts().at(-1)).toMatchObject({ thread_ts: root, text: NOW });

  // A later outage is said again, once.
  s.state("failed", "parked", { reason: "没能接着做", cant: { why: "other", computer: "Macbook Pro M3", what: "Codex", resume: true } });
  await waitFor(() => s.posts().length === before + 3);
  expect(s.posts().at(-1)!.text).toBe("我在 Macbook Pro M3 上跑，它现在没响应；它一醒我就接着。");
});

// D988 (refines the above): a word to a run whose session is up waits a little for the
// run's own answer; one that hears nothing gets one line, once (here no way to ask the run first).
test("a word that reaches a run whose session is up waits for its report; unanswered, the door says one line, once", async () => {
  const s = setup();
  const root = await planPosted(s);
  const before = s.posts().length;
  s.rig.sl.inChannel(APPROVER, "在 GA 流程了么？", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 1);
  s.rig.clock.advance(ANSWER_ASK_MS - 1000);
  await settle();
  expect(s.posts()).toHaveLength(before);
  s.rig.clock.advance(2000);
  await waitFor(() => s.posts().length === before + 1);
  expect(s.posts().at(-1)).toMatchObject({ thread_ts: root, text: "还在做，你的消息看到了。" });
  // Never echoed, never said twice for the same word.
  expect(String(s.posts().at(-1)!.text)).not.toContain("在 GA 流程了么");
  s.rig.clock.advance(10 * ANSWER_SAY_MS);
  await settle();
  expect(s.posts()).toHaveLength(before + 1);
});

// D985 (hel 13:40, task ig2cumi2): the run's first session after its Mac updated itself
// came up without Ducter's tools; the thread heard nothing after 「这件我接了」. Now the start is
// refused twice and fails with cant.tools: the thread hears one honest line saying so.
test("hel 13:40: a run whose session came up without Ducter's tools says so in its thread, once", async () => {
  const s = setup();
  await planPosted(s);
  const sent = () => [...s.rig.sl.sent("chat.postMessage"), ...s.rig.sl.sent("chat.update")].filter((p) => p.channel === RELEASE).map((p) => String(p.text ?? ""));
  const before = sent().length;
  const LINE = "我在 Macbook Pro M3 上起的会话没连上 Ducter，没法汇报，也没法在这里回话，所以还没动手；已经告诉 wey-gu 了。";
  s.state("failed", "archived", { reason: "Codex started twice without Ducter's tools", cant: { why: "agent", computer: "Macbook Pro M3", what: "", tools: true } });
  await waitFor(() => sent().slice(before).some((t) => t.includes(LINE)));
  // The same failure said again (the ladder's retry, a restart) is not said twice.
  const n = sent().length;
  s.state("failed", "archived", { reason: "Codex started twice without Ducter's tools", cant: { why: "agent", computer: "Macbook Pro M3", what: "", tools: true } });
  await settle();
  expect(sent().slice(n).filter((t) => t.includes(LINE))).toHaveLength(0);
  // A start that failed for any other reason, never run, stays as it was (no line of D974's).
  expect(sent().filter((t) => t.includes("没响应"))).toHaveLength(0);
});

// D993 (hel 2026-12-11 08:25–08:34, local): M3 was connected; its parked session took 9 minutes to come
// back and the thread heard 「它现在没响应」. A computer that is connected is bringing the session back.
test("a word while a parked session is brought back on a connected computer hears that, never 没响应", async () => {
  const s = setup({ reachable: true });
  const root = await planPosted(s);
  s.report("progress", "RC1 的构建都过了，等 GA 确认。");
  await settle();
  const before = s.posts().length;
  s.state("blocked", "parked");
  s.state("blocked", "provisioning");
  s.rig.sl.inChannel(APPROVER, "确认 go ga", { thread_ts: root }, RELEASE);
  await waitFor(() => s.told.length === 1);
  s.rig.clock.advance(DOWN_AFTER_MS + 1000);
  await waitFor(() => s.posts().length === before + 1);
  const text = String(s.posts().at(-1)!.text);
  expect(text).toStartWith("正在 Macbook Pro M3 上把会话接上，接上就回你。");
  expect(text).not.toContain("没响应");
});
