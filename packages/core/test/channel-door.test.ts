// D883: a post in a channel bound to an Auto's inbox goes straight to the Auto. Against
// the fake Slack and the fake clock (channels-rig): the expense scenario of design/channels.md §18.1. A
// colleague who has no Ducter and isn't in the owner's Mem Space posts a receipt in #claim; the Auto's
// task opens by itself, the thread hears it, and the owner's partner is never woken unless the Auto
// asks the owner for a yes.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, Helper, LogEvent, MediaRef } from "@ducter/protocol";
import { autoWhere } from "../src/auto-where.ts";
import type { Computer } from "../src/candidates.ts";
import { createChannelBind, type ChannelBind } from "../src/channel-bind.ts";
import { ackText, createChannelDoor, DOOR_QUESTION_ID, doorPrompt, doorReader, type ChannelDoor, type DoorVerdict } from "../src/channel-door.ts";
import { createDecide, modelBackend } from "../src/decide.ts";
import { triggersPartner } from "../src/core.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { createMediaStore } from "../src/media.ts";
import { channelRig, waitFor } from "./channels-rig.ts";

const CLAIM = "C0CLAIM01";
const CHANNELS_MD = `| Channel | Channel id | Feeds inbox | Auto |
|---|---|---|---|
| #claim | \`${CLAIM}\` | \`expenses\` | \`auto/expense-check/AUTO.md\` |
`;

let rig: ReturnType<typeof channelRig> | undefined;
let door: ChannelDoor | undefined;
afterEach(() => {
  door?.stop();
  door = undefined;
  rig?.stop();
  rig = undefined;
});

type Opened = { persona: string; title: string; brief: string; place?: { kind: "none"; device?: string }; harness?: string; unattended?: true; untrusted?: { from: string[] }; media?: MediaRef[] };

function setup(o: { judge?: (text: string) => DoorVerdict | undefined | Promise<DoorVerdict | undefined>; daily?: number; noRunner?: boolean; every?: boolean; where?: Parameters<typeof createChannelDoor>[0]["where"]; ready?: { go: boolean; said: string[] }; keep?: boolean } = {}) {
  rig = channelRig({ slackChannels: { [CLAIM]: "claim" }, slackNames: { USTRANGE1: "Mia Chen" } });
  const helper: Helper = { id: "h_exp", name: "expenses", about: "报销单：打车、餐费、住宿", brief: "Check each claim against the expense policy.", persona: "default", agentId: "a1", state: "on", createdAt: "2026-12-05T00:00:00Z", mem: "ready", ...(o.daily ? { daily: o.daily } : {}) };
  const told: { taskId: string; text: string }[] = [];
  const opened: Opened[] = [];
  const asked: string[] = [];
  const ended = new Set<string>();
  const handoffs: Handoffs = createHandoffs({ log: rig.log, helper: (id) => (id === helper.id ? helper : undefined), now: () => rig!.clock.now() });
  let bind: ChannelBind | undefined;
  let n = 0;
  door = createChannelDoor({
    log: rig.log,
    now: () => rig!.clock.now(),
    lang: () => "zh",
    helper: (id) => (id === helper.id ? helper : undefined),
    runner: () => (o.noRunner ? undefined : { openTask: async (input) => (opened.push(input), { taskId: `t_exp${++n}` }) }),
    handoffs: () => handoffs,
    post: (id, text) => bind!.reply(id, text),
    owner: () => "wey-gu",
    ...(o.where ? { where: o.where } : {}),
  });
  bind = createChannelBind({
    // D939 (G): the person's own Slack account (the one rig.linked links).
    self: (svc) => (svc === "slack" ? "UWEY" : undefined),
    dataDir: rig.dir,
    log: rig.log,
    now: () => 1_700_000_000_000,
    lang: () => "zh",
    handoffs,
    // D930: `every` is an Auto whose wake says to read every new post there.
    local: (inbox) => (inbox === "expenses" ? { helper: helper.id, title: "报销核对", owner: "wey-gu", about: helper.about, ...(o.every ? { every: true } : {}) } : undefined),
    tellTask: async (taskId, text) => (told.push({ taskId, text }), true),
    atWork: (taskId) => !ended.has(taskId),
    post: (chat, text, thread, as) => rig!.hub.postAs("slack", chat, text, thread, as),
    chatName: (chat) => rig!.hub.chatName("slack", chat),
    judge: async (q) => (asked.push(q.reaction ? `:${q.reaction}:` : q.text), o.judge ? o.judge(q.text) : "work"),
    door: door!,
    // D893: a post's files kept in the home's media store.
    ...(o.keep ? { keep: (b: Uint8Array, name: string) => createMediaStore(rig!.dir).put(b, { name, sent: true }) } : {}),
    // D890: the Auto's Ready check as its gate says it (the held line said once, by the gate).
    ...(o.ready ? { ready: async (h: string) => (o.ready!.go ? true : (o.ready!.said.includes(h) || o.ready!.said.push(h), false)) } : {}),
  });
  bind.load({ repo: "acme/flow", commit: "abc123", channels: CHANNELS_MD, autos: [] });
  rig.hub.setBinding(bind);
  return { rig, bind, handoffs, told, opened, asked, helper, ended, door: door! };
}

const bound = () => rig!.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 200 }).filter((e) => (e.body as Bodies["bridge_msg"]).binding) as LogEvent<"bridge_msg">[];
const posts = () => rig!.sl.sent("chat.postMessage").filter((p) => p.channel === CLAIM);
const report = (taskId: string, state: Bodies["report"]["state"], summary: string) =>
  rig!.log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state, summary, questions: [], evidence: [] } } as never) as LogEvent<"report">;

test("a colleague outside the Space posts a receipt: the Auto's task opens at once, the thread hears it, the owner's partner never wakes", async () => {
  const { rig, handoffs, told, opened, door } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费", { subtype: "file_share", files: [{ id: "F9", name: "didi.jpg", size: 3, url_private_download: `${rig.sl.api.replace(/\/api$/, "")}/files/none` }] }, CLAIM);
  await waitFor(() => opened.length === 1);
  // The item is the one hand-off record, taken by the Auto's own task, never woken through the partner.
  const e = bound()[0]!;
  expect(e.body).toMatchObject({ direction: "in", helper: "h_exp", state: "auto", binding: { kind: "act", whoId: "USTRANGE1" } });
  expect(triggersPartner(e)).toBe(false);
  expect(handoffs.byMessage(e.body.messageId)).toMatchObject({ state: "taken", taskId: "t_exp1", from: { binding: `slack:${CLAIM}/${root}` } });
  // The task: the helper's partner, unattended, marked as carrying a chat's words, the post fenced as data.
  const t = opened[0]!;
  expect(t).toMatchObject({ persona: "default", unattended: true, untrusted: { from: ["chat"] } });
  expect((t as { goalFrom?: { message?: string } }).goalFrom?.message).toBeString(); // D1135: whose post it is, for code to read
  expect(t.brief).toContain("Check each claim against the expense policy.");
  expect(t.brief).toContain("<channel-message>");
  expect(t.brief).toContain("上周出差的打车费");
  expect(t.brief).toContain('"name": "didi.jpg"');
  // Who wrote: the chat app's identity, said as exactly that (no people table).
  expect(t.brief).toContain("the chat app's user");
  expect(t.brief).toContain("USTRANGE1");
  // 收到 in the thread, under the Auto's name.
  await waitFor(() => posts().length === 1);
  expect(posts()[0]).toMatchObject({ thread_ts: root, username: "报销核对（wey-gu 的 Auto）", text: "我是 wey-gu 的报销核对，这件我接了：「上周出差的打车费」" });
  // One question when something is missing: into the thread; the answer goes into the task.
  expect(await door.reply("t_exp1", "麻烦补一下出差审批单号")).toBe(true);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "麻烦补一下出差审批单号" });
  // The question names who it waits on (who asked, where), never "an unnamed agent" (hel 2026-12-09).
  const asked = rig.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 200 }).map((x) => x.body as Bodies["bridge_msg"]).filter((b) => b.direction === "out" && b.text === "麻烦补一下出差审批单号");
  expect(asked[0]?.to).toMatch(/\(#/);
  rig.sl.inChannel("USTRANGE1", "TRIP-2291", { thread_ts: root }, CLAIM);
  await waitFor(() => told.length === 1);
  expect(told[0]!.taskId).toBe("t_exp1");
  // Done: the summary goes into the thread (the task said nothing there since the answer), the record ends, nobody wakes.
  const done = report("t_exp1", "done", "已登记：打车 86 元，出差 TRIP-2291，按准则第 3 版核对过，等财务付款。");
  expect(door.wakes(done)).toBe(false);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "已登记：打车 86 元，出差 TRIP-2291，按准则第 3 版核对过，等财务付款。" });
  await waitFor(() => handoffs.ofHelper("h_exp")[0]?.state === "done");
  // Nothing of it reached the owner's conversation.
  expect(rig.userMsgs()).toEqual([]);
});

// D935: hel 2026-12-08, mem-release (`computer: Macbook Pro M3`, `agent: codex`): its
// binding carried both from 15:11, yet Siwei's 「再发一个 rc 吧」 in #release at 15:51 opened on the home
// with Claude Code. The door opened the item itself and never asked where the file says (only the
// partner's task_open did, D927). Now the door places it the same way, read from the binding at each item.
test("a bound item opens where the Auto's file says (computer and agent); what couldn't hold is the brief's first line", async () => {
  const comps: Computer[] = [
    { id: "local", name: "hel", home: true, state: "awake", alwaysOn: true, mac: false, harnesses: [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true }] },
    { id: "d1f365f665", name: "Macbook Pro M3", home: false, state: "awake", alwaysOn: true, mac: true, harnesses: [{ harness: "codex", installed: true, loggedIn: true, canBePartner: false }] },
  ];
  const settings = { brain: { harness: "claude-code" } } as Parameters<typeof autoWhere>[2]["settings"];
  let c = comps;
  const file = { computer: "Macbook Pro M3", agent: "codex" };
  const { rig, opened } = setup({ every: true, where: async () => autoWhere(file, c, { title: "mem-release", lang: "en", settings }) });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "再发一个 rc 吧", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(opened[0]).toMatchObject({ place: { kind: "none", device: "d1f365f665" }, harness: "codex" });
  expect(opened[0]!.brief.startsWith("This is one piece of work")).toBe(true);
  // The Mac asleep: Ducter picks; the line is said once, on the item.
  c = [comps[0]!, { ...comps[1]!, state: "asleep" }];
  rig.sl.inChannel("UKAI00001", "再发一个 rc2", {}, CLAIM);
  await waitFor(() => opened.length === 2);
  expect(opened[1]!.place).toBeUndefined();
  expect(opened[1]!.brief.split("\n")[0]).toContain("which is asleep now, so this one runs where Ducter picks.");
});

test("no where (an Auto whose file names neither): the item opens as before", async () => {
  const { rig, opened } = setup({ every: true, where: async () => undefined });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(opened[0]!.place).toBeUndefined();
  expect(opened[0]!.harness).toBeUndefined();
});

test("the Auto asking its owner for a yes (before marking paid) wakes the owner's partner; a task that broke does too and the thread hears it", async () => {
  const { rig, opened, door, handoffs } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("UKAI00001", "报销：12 月 3 日打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(door.wakes(report("t_exp1", "progress", "reading the receipt"))).toBe(false);
  expect(door.wakes(report("t_exp1", "needs_input", "Mark E-104 paid?"))).toBe(true);
  const failed = report("t_exp1", "failed", "the expense system refused the login");
  expect(door.wakes(failed)).toBe(true);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "这件没能办完，交回给 wey-gu 了。" });
  await waitFor(() => handoffs.ofHelper("h_exp")[0]?.state === "returned");
  // Anything not a bound item's is untouched.
  expect(door.wakes(report("t_other", "done", "x"))).toBe(true);
});

test("a task that answered in the thread itself: its done isn't posted a second time", async () => {
  const { rig, opened, door } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "报销：午饭 120 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1);
  expect(await door.reply("t_exp1", "核对好了：午饭 120 元，已记为同意，付款还是财务来。")).toBe(true);
  report("t_exp1", "done", "Recorded as agreed: lunch 120.");
  await new Promise((r) => setTimeout(r, 80));
  expect(posts().map((p) => p.text)).toEqual(["我是 wey-gu 的报销核对，这件我接了：「报销：午饭 120 元」","核对好了：午饭 120 元，已记为同意，付款还是财务来。"]);
});

test("thanks and chit-chat in the channel make no item: no task, no reply, nobody woken; a later post in that thread is read again", async () => {
  const { rig, opened, asked, handoffs } = setup({ every: true, judge: (t) => (/谢谢|午饭吃啥/.test(t) ? "not" : "work") });
  await rig.linked("slack");
  const root = rig.sl.inChannel("UKAI00001", "谢谢财务！", {}, CLAIM);
  await waitFor(() => bound().length === 1);
  const e = bound()[0]!;
  expect(e.body.state).toBe("not_work");
  expect(triggersPartner(e)).toBe(false);
  expect(handoffs.byMessage(e.body.messageId)).toBeUndefined();
  expect(opened).toEqual([]);
  expect(posts()).toEqual([]);
  // In that same thread, something that is work: it is read again, and it is an item.
  rig.sl.inChannel("UKAI00001", "对了，还有一张 45 元的停车票", { thread_ts: root }, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(asked).toEqual(["谢谢财务！", "对了，还有一张 45 元的停车票"]);
  expect(opened[0]!.brief).toContain("45 元的停车票");
});

test("a thanks after the Auto finished opens nothing; the model judges, no phrase list (the reader's words are what it got)", async () => {
  const { rig, handoffs, opened, asked, ended, told } = setup({ every: true, judge: (t) => (t.includes("辛苦") ? "not" : "work") });
  await rig.linked("slack");
  const root = rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  ended.add("t_exp1");
  report("t_exp1", "done", "已登记：打车 86 元。");
  await waitFor(() => posts().length === 2);
  await waitFor(() => handoffs.all()[0]?.state === "done"); // recorded, not only posted: a word before that is for the task still at work
  rig.sl.inChannel("UKAI00001", "辛苦了", { thread_ts: root }, CLAIM);
  await waitFor(() => asked.length === 2);
  await new Promise((r) => setTimeout(r, 50));
  expect(opened).toHaveLength(1);
  expect(bound().at(-1)!.body.state).toBe("not_work");
  // D934: what is work after it finished reopens the same task, its outcome posted again.
  rig.sl.inChannel("UKAI00001", "还有一张 45 元的停车票", { thread_ts: root }, CLAIM);
  await waitFor(() => told.length === 1);
  expect(told[0]!.taskId).toBe("t_exp1");
  expect(opened).toHaveLength(1);
  ended.delete("t_exp1");
  report("t_exp1", "done", "已补登：停车 45 元。");
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("已补登：停车 45 元。");
});

test("the reader down or unsure: it is work (the Auto can still decline it)", async () => {
  const { rig, opened } = setup({ every: true, judge: () => Promise.reject(new Error("no model")) });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
});

test("past the Auto's daily cap, or with no runner yet, the item waits for the owner as before (the partner's card)", async () => {
  const { rig, opened, handoffs } = setup({ every: true, daily: 1 });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  // The day's count is the Auto's first words in its threads: wait for the first one's (a race before).
  await waitFor(() => posts().length === 1);
  await rig.hub.idle(); // and noted by the hub, not only heard by Slack
  rig.sl.inChannel("UKAI00001", "报销：午饭 120 元", {}, CLAIM);
  await waitFor(() => bound().length === 2);
  const second = bound()[1]!;
  expect(second.body.state).toBeUndefined();
  expect(triggersPartner(second)).toBe(true);
  expect(handoffs.byMessage(second.body.messageId)).toMatchObject({ state: "given" });
  expect(opened).toHaveLength(1);
});

test("the owner posting in the channel is a claimant like anyone: an item for the Auto, never a rule change", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("UWEY00001", "以后超过 500 的先问我。另外报销：机场大巴 30 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  const e = bound()[0]!;
  expect(e.body).toMatchObject({ state: "auto", binding: { whoId: "UWEY00001" } });
  expect(e.body.mine).toBeUndefined();
  expect(opened[0]!.brief).toContain("They are not the user");
});

test("the reader: through the decision port, the measured {work: true|false} answer, two tries, anything unreadable is work", async () => {
  const q = { auto: "报销核对", about: "报销单", channel: "#claim", who: "kai", known: true, text: "谢谢", files: [] };
  expect(doorPrompt(q)).toContain('"""谢谢"""');
  const reads: Bodies["decide_read"][] = [];
  const on = (answer: () => string) => createDecide({ backend: () => modelBackend(() => async () => ({ text: answer() })), now: () => 0, log: (b) => reads.push(b) });
  expect(await doorReader(on(() => '```json\n{"work": false, "why": "thanks"}\n```'))(q)).toBe("not");
  expect(await doorReader(on(() => '{"work": true}'))(q)).toBe("work");
  let n = 0;
  expect(await doorReader(on(() => (n++, "hmm")))(q)).toBe("work");
  expect(n).toBe(2);
  // Logged without the words: which door, the wording's id, the pick, and that it fell back.
  expect(reads.map((r) => [r.door, r.question, r.pick, r.fell])).toEqual([
    ["door", DOOR_QUESTION_ID, "not", undefined],
    ["door", DOOR_QUESTION_ID, "work", undefined],
    ["door", DOOR_QUESTION_ID, "work", "error"],
  ]);
  expect(JSON.stringify(reads)).not.toContain("谢谢");
});

test("an item the Auto declines is said back into the thread (D609) and wakes nobody", async () => {
  const { rig, opened, door, handoffs } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("USTRANGE1", "帮我订一张去上海的机票", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await handoffs.finishForTask("t_exp1", "declined", { why: "报销核对只登记已经花了的钱", say: false });
  expect(door.wakes(report("t_exp1", "blocked", "Declined: not an expense claim."))).toBe(false);
});

// D914 (research/299 case 9): a post that @-mentions people and not the bot is
// addressed to those people. Live in #release: 「<@U0BQ59FQUDA> 在处理吗?」 asked a teammate whether
// they were on the rc; the door took it for the release Auto and answered 收到 under the Auto's name.
const chatOthers = () => rig!.log.read({ stream: "channel", kinds: ["chat_other"], limit: 100 });

test("a root post that @-mentions another teammate, not the bot, is theirs: no read, no mail, no reply, no reaction (watching every post too)", async () => {
  const { rig, opened, asked, handoffs } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "<@U0BQ59FQUDA> 在处理吗?", {}, CLAIM);
  rig.sl.inChannel("UKAI00001", "<!subteam^S0REL|@release> rc 好了吗", {}, CLAIM);
  rig.sl.inChannel("UKAI00001", "<!here> 今天发版", {}, CLAIM);
  await new Promise((r) => setTimeout(r, 120));
  expect(asked).toEqual([]);
  expect(bound()).toEqual([]);
  expect(opened).toEqual([]);
  expect(handoffs.ofHelper("h_exp")).toEqual([]);
  expect(posts()).toEqual([]);
  expect(rig.sl.sent("reactions.add")).toEqual([]);
  // A post with no @ right after is the Auto's, for an Auto that watches every post.
  rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
});

test("an Auto whose wake says to watch every post keeps the old door: an un-addressed post is read, the person's own @ of the bot at the top is the partner's", async () => {
  const { rig, opened, asked } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("UWEY", "<@UBOT> 这周报销了多少？", {}, CLAIM);
  rig.sl.mentions("UWEY", CLAIM, "这周报销了多少？");
  await waitFor(() => rig!.userMsgs().length === 1);
  await new Promise((r) => setTimeout(r, 80));
  expect(bound()).toEqual([]);
  expect(opened).toEqual([]);
  expect(posts()).toEqual([]);
  rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(asked).toEqual(["报销：打车 86 元"]);
});

// D969 (research/299 case 9): a colleague who @s the bot by habit in a channel whose
// Auto reads every post ("@Ducter here's my taxi receipt") reached the owner's partner, which could
// only make the owner a card. It is the Auto's, as an @ of the bot is in any bound channel: asked, so not read.
test("a teammate's @ of the bot in a channel whose Auto watches every post is the Auto's, unread, and never the partner's", async () => {
  const { rig, opened, asked } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "<@UBOT> 上周出差的打车费", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await new Promise((r) => setTimeout(r, 80));
  expect(asked).toEqual([]);
  expect(chatOthers()).toEqual([]);
  expect(bound()[0]!.body).toMatchObject({ state: "auto", binding: { whoId: "UKAI00001" } });
  // Inside a thread it was never called into, the same: the @ calls it into that thread.
  rig.sl.inChannel("UKAI00002", "<@UBOT> 这张也报一下", { thread_ts: "1700000999.000100" }, CLAIM);
  await waitFor(() => bound().length === 2);
  expect(bound()[1]!.body.binding).toMatchObject({ whoId: "UKAI00002", kind: "act" });
  expect(chatOthers()).toEqual([]);
});

// D930: by default an Auto wakes only on posts addressed to it. A post at the
// top is its own only when it @-mentions Ducter's bot (or the Auto by name); a thread it was called
// into is its conversation, every reply in it passed on, the ones said to someone else as context.
test("by default a post nobody addressed to the Auto is ignored in silence: no read, no mail, no word, nobody woken", async () => {
  const { rig, opened, asked, handoffs } = setup();
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "报销：打车 86 元", {}, CLAIM);
  rig.sl.inChannel("UKAI00001", "今天谁有空看一下 rc", {}, CLAIM);
  await new Promise((r) => setTimeout(r, 150));
  expect(asked).toEqual([]);
  expect(bound()).toEqual([]);
  expect(opened).toEqual([]);
  expect(handoffs.ofHelper("h_exp")).toEqual([]);
  expect(posts()).toEqual([]);
  expect(chatOthers()).toEqual([]);
  expect(rig.userMsgs()).toEqual([]);
});

test("an @ of the bot at the top is the Auto's: taken without a read, its thread bound, the first word says who speaks", async () => {
  const { rig, opened, asked, handoffs } = setup();
  await rig.linked("slack");
  // Slack sends it twice: the channel's message with the @ in it, and app_mention (the same ts).
  const root = rig.sl.inChannel("USTRANGE1", "<@UBOT> 报销：打车 86 元", {}, CLAIM);
  rig.sl.mentions("USTRANGE1", CLAIM, "报销：打车 86 元", { ts: root });
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1);
  await new Promise((r) => setTimeout(r, 80));
  expect(asked).toEqual([]);
  expect(opened).toHaveLength(1);
  const e = bound()[0]!;
  expect(e.body).toMatchObject({ state: "auto", binding: { kind: "act", whoId: "USTRANGE1" } });
  expect(handoffs.byMessage(e.body.messageId)).toMatchObject({ from: { binding: `slack:${CLAIM}/${root}` } });
  // Who wrote is in the envelope: the chat app's id and name, for the Auto's words to judge who may say yes.
  expect(opened[0]!.brief).toContain('"slack_user_id": "USTRANGE1"');
  expect(opened[0]!.brief).toContain('"name": "Mia Chen"');
  expect(posts()[0]).toMatchObject({ thread_ts: root, text: "我是 wey-gu 的报销核对，这件我接了：「报销：打车 86 元」" });
  expect(chatOthers()).toEqual([]);
  expect(rig.userMsgs()).toEqual([]);
});

test("the Auto named at the top (@{its name}) is the Auto's too", async () => {
  const { rig, opened } = setup();
  await rig.linked("slack");
  rig.sl.inChannel("UKAI00001", "@报销核对 午饭 120 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
});

test("in a thread the Auto was called into, a reply without @ reaches it; a reply that @-mentions only someone else is context, never answered", async () => {
  const { rig, opened, told, ended, asked } = setup();
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "<@UBOT> 报销：打车 86 元", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1);
  rig.sl.inChannel("USTRANGE1", "TRIP-2291", { thread_ts: root }, CLAIM);
  await waitFor(() => told.length === 1);
  expect(told[0]!.text).toContain("TRIP-2291");
  rig.sl.inChannel("USTRANGE1", "<@UKAI00001> 你那张发票也一起交吧", { thread_ts: root }, CLAIM);
  await waitFor(() => told.length === 2);
  // Said to someone else: passed on as context, marked so, and nothing is posted for it.
  expect(told[1]!.text).toContain("你那张发票也一起交吧");
  expect(told[1]!.text).toContain('"addressed": "others"');
  expect(posts()).toHaveLength(1);
  expect(opened).toHaveLength(1);
  // After its task ended, a reply said to someone else opens nothing and wakes nobody ...
  ended.add("t_exp1");
  report("t_exp1", "done", "已登记：打车 86 元。");
  await waitFor(() => posts().length === 2);
  rig.sl.inChannel("UKAI00001", "<@USTRANGE1> 收到发票了，谢谢", { thread_ts: root }, CLAIM);
  await new Promise((r) => setTimeout(r, 120));
  expect(opened).toHaveLength(1);
  expect(posts()).toHaveLength(2);
  expect(asked).toEqual([]);
  // ... and the next word to the Auto in that thread reopens the same task, carrying it along
  // (D934: one thread is one item; never a second task for it).
  rig.sl.inChannel("USTRANGE1", "<@UBOT> 还有一张 45 元的停车票", { thread_ts: root }, CLAIM);
  await waitFor(() => told.length === 3);
  expect(opened).toHaveLength(1);
  expect(told[2]!.taskId).toBe("t_exp1");
  expect(told[2]!.text).toContain("45 元的停车票");
  expect(told[2]!.text).toContain("收到发票了，谢谢");
});

test("D934: a follow-up for an item whose task ended reopens that task, and while its Auto isn't ready it is held with one line, then runs once", async () => {
  const ready = { go: false, said: [] as string[] };
  const { rig, bind, opened, told, ended, asked, handoffs } = setup({ ready, judge: () => "not" });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "<@UBOT> 再发一个 rc 吧", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  // Its task ended from outside while the item stayed open (hel: a merged PR it only cited).
  ended.add("t_exp1");
  expect(handoffs.ofTask("t_exp1")?.state).toBe("taken");
  rig.sl.reacts("USTRANGE1", CLAIM, root, "ok");
  await waitFor(() => bound().filter((e) => e.body.state === "held").length === 1);
  rig.sl.reacts("USTRANGE1", CLAIM, root, "eyes");
  await waitFor(() => bound().filter((e) => e.body.state === "held").length === 2);
  // Held: nothing told, no new task, never judged away; one line for both (the gate's own, said once).
  expect(told).toEqual([]);
  expect(opened).toHaveLength(1);
  expect(asked).toEqual([]);
  expect(ready.said).toEqual(["h_exp"]);
  expect(bound().filter((e) => e.body.state === "held").map((e) => e.body.taskId)).toEqual(["t_exp1", "t_exp1"]);
  // Not ready still: a flush holds them again, saying nothing more.
  await bind.flush();
  expect(told).toEqual([]);
  // Ready: the held follow-ups run in the same task, once each, in order.
  ready.go = true;
  await bind.flush();
  expect(told.map((x) => x.taskId)).toEqual(["t_exp1", "t_exp1"]);
  expect(told[0]!.text).toContain('"reaction": "ok"');
  expect(told[1]!.text).toContain('"reaction": "eyes"');
  await bind.flush();
  expect(told).toHaveLength(2);
  expect(opened).toHaveLength(1);
});

// D1042 (hel, 2026-12-15): the 0.10.139 task reported "done" early and carried on; its item was
// closed, so every later reply in #release took the reopen path and the Ready gate held all twelve.
test("D1042: an item marked done whose task is still at work takes the thread's words at once; what was held goes in as one", async () => {
  const ready = { go: false, said: [] as string[] };
  const { rig, bind, opened, told, ended, handoffs } = setup({ ready });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "<@UBOT> 发 rc .139 然后尽快 ga", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  const h = handoffs.ofTask("t_exp1")!;
  // Ended for a moment while not ready (a held word), then at work again with its item closed early.
  ended.add("t_exp1");
  rig.sl.inChannel("USTRANGE1", "你能试试转而在 haswell 做么？", { thread_ts: root }, CLAIM);
  await waitFor(() => bound().filter((e) => e.body.state === "held").length === 1);
  await handoffs.finish(h.handoffId, "done", { outcome: "官网 #665 合并了，0.10.139 还没发" });
  ended.delete("t_exp1");
  rig.sl.inChannel("USTRANGE1", "我们修复了 403 的问题应该，你看看再？", { thread_ts: root }, CLAIM);
  // Not ready, yet nothing waits: the task is at work, so both words go in, the held one first, as one message.
  await waitFor(() => told.length >= 2);
  expect(told.map((x) => x.taskId)).toEqual(["t_exp1", "t_exp1"]);
  expect(told[0]!.text).toContain("haswell");
  expect(told[1]!.text).toContain("403");
  expect(bound().filter((e) => e.body.state === "held")).toHaveLength(1);
  expect(opened).toHaveLength(1);
  await bind.flush();
  expect(told).toHaveLength(2);
});

test("D1042: what the gate held for a task now at work goes in on the next flush, as one message in order", async () => {
  const ready = { go: false, said: [] as string[] };
  const { rig, bind, opened, told, ended } = setup({ ready });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "<@UBOT> 发 rc .139 然后尽快 ga", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  ended.add("t_exp1");
  rig.sl.inChannel("USTRANGE1", "全力继续吧", { thread_ts: root }, CLAIM);
  rig.sl.inChannel("TJ0000001", "卡住了？", { thread_ts: root }, CLAIM);
  await waitFor(() => bound().filter((e) => e.body.state === "held").length === 2);
  ended.delete("t_exp1");
  await bind.flush();
  expect(told).toHaveLength(1);
  expect(told[0]!.text).toMatch(/没送到你这里|didn't reach you/);
  expect(told[0]!.text.indexOf("全力继续吧")).toBeLessThan(told[0]!.text.indexOf("卡住了"));
});

test("an @ of the bot inside some other thread calls the Auto into it: that thread becomes its conversation", async () => {
  const { rig, opened, told } = setup();
  await rig.linked("slack");
  const root = rig.sl.inChannel("UKAI00001", "上周出差谁去了？", {}, CLAIM);
  rig.sl.inChannel("UKAI00001", "我和 Mia", { thread_ts: root }, CLAIM);
  await new Promise((r) => setTimeout(r, 80));
  expect(bound()).toEqual([]);
  rig.sl.inChannel("USTRANGE1", "<@UBOT> 帮我报一下这趟的打车费 86 元", { thread_ts: root }, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1);
  expect(posts()[0]).toMatchObject({ thread_ts: root });
  rig.sl.inChannel("USTRANGE1", "发票在这", { thread_ts: root }, CLAIM);
  await waitFor(() => told.length === 1);
});

test("the Auto's first word comes after the read and says who is speaking and what it took", async () => {
  let release: (v: DoorVerdict) => void = () => {};
  const { rig, opened } = setup({ every: true, judge: () => new Promise<DoorVerdict>((r) => (release = r)) });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费，麻烦核一下\n明细见附件", {}, CLAIM);
  // While the read is out, nothing is said and nothing opens.
  await new Promise((r) => setTimeout(r, 80));
  expect(posts()).toEqual([]);
  expect(opened).toEqual([]);
  release("work");
  await waitFor(() => posts().length === 1);
  expect(posts()[0]).toMatchObject({ thread_ts: root, text: "我是 wey-gu 的报销核对，这件我接了：「上周出差的打车费，麻烦核一下」" });
  expect(opened).toHaveLength(1);
});

test("the first word in English; the gist is the poster's own first line, cut at 60", async () => {
  const s = setup({ every: true });
  await s.rig.linked("slack");
  s.rig.sl.inChannel("USTRANGE1", "Taxi to the airport last Friday, 42 dollars", {}, CLAIM);
  await waitFor(() => posts().length === 1);
  expect(posts()[0]!.text).toBe("报销核对 (wey-gu's Auto) here. I've taken this: “Taxi to the airport last Friday, 42 dollars”");
  expect(ackText({ auto: "mem-release", owner: "wey-gu", text: "rc2 可以发了吗，测试都过了", files: [] }, "zh")).toBe("我是 wey-gu 的 mem-release，这件我接了：「rc2 可以发了吗，测试都过了」");
  expect(ackText({ auto: "发版", text: "发".repeat(70), files: [] }, "zh")).toBe(`我是发版，这件我接了：「${"发".repeat(59)}…」`);
  expect(ackText({ auto: "mem-release", text: "", files: ["notes.pdf"] }, "en")).toBe("mem-release here. I've taken this: “notes.pdf”");
});

// D939 (B, E): hel 2026-12-09, mem-release's questions reached only the owner's Ducter; a colleague
// who started the release in #release would have waited in silence. A question goes into the thread
// too, once; one only the owner can answer (the push gate) is said there as waiting on them.
test("a task's question goes into its thread, once; a push only the owner can allow is said as waiting on them", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费，发票在附件", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1); // the ack
  const ask = (questions: unknown[]) =>
    rig!.log.append({ stream: "task:t_exp1", origin: "task", kind: "report", body: { taskId: "t_exp1", state: "needs_input", summary: "等补充", questions, evidence: [] } } as never);
  ask([{ id: "q1", text: "麻烦补一下出差审批单号", blocking: true, reversible: true }]);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "麻烦补一下出差审批单号" });
  // The same question reported again is not said twice.
  ask([{ id: "q1", text: "麻烦补一下出差审批单号", blocking: true, reversible: true }]);
  await new Promise((r) => setTimeout(r, 80));
  expect(posts()).toHaveLength(2);
  // The person answers in the thread; then a push only the owner can allow is said as waiting on them.
  rig.sl.inChannel("USTRANGE1", "TRIP-2291", { thread_ts: root }, CLAIM);
  await new Promise((r) => setTimeout(r, 80));
  ask([{ id: "q2", text: "推送分支 claims/2291？", blocking: true, reversible: false, step: "branch_push" }]);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("在等 wey-gu 确认：推送分支 claims/2291？\nwey-gu 在这里回一句就行，在 Ducter 里点也可以。");
});

// D939 (E): hel 2026-12-09, GA stopped on a gate and the thread heard nothing. A stop the task
// itself reports (blocked) is said in the thread once; the same reason twice is said once.
test("a task's own stop is said in its thread, once per reason", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费，发票在附件", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1); // the ack
  const stop = (summary: string) =>
    rig!.log.append({ stream: "task:t_exp1", origin: "task", kind: "report", body: { taskId: "t_exp1", state: "blocked", summary, questions: [], evidence: [] } } as never);
  stop("准则第 3 版要求出差审批单，单号还没有");
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "先停在这儿：准则第 3 版要求出差审批单，单号还没有" });
  stop("准则第 3 版要求出差审批单，单号还没有");
  await new Promise((r) => setTimeout(r, 80));
  expect(posts()).toHaveLength(2);
});

// D965: an answer the owner's Ducter gave from their own words is labeled as theirs in the thread,
// quoting them only when the words were said in that thread; words said to Ducter stay private.
test("an answer given as the owner said is labeled in the thread, their private words kept private", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费，发票在附件", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1); // the ack
  const card = (decisionId: string) => rig!.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId, taskId: "t_exp1", question: "按合同价报销吗？", goLabel: "报销", defaultOption: "hold" } } as never);
  const answer = (decisionId: string, where: "thread" | "ducter", quote: string) =>
    rig!.log.append({ stream: "channel", origin: "system", kind: "decision_resolved", body: { decisionId, option: "reply", by: "standin", text: "按合同价报销。", standin: { quote, source: "said", where } } } as never);
  card("d_thread");
  answer("d_thread", "thread", "打车费按合同价报就行");
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "wey-gu 的 Ducter 按 wey-gu 说过的回：按合同价报销。（wey-gu 说过：「打车费按合同价报就行」）" });
  card("d_private");
  answer("d_private", "ducter", "我私下跟你说过，按合同价");
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("wey-gu 的 Ducter 按 wey-gu 之前说过的回：按合同价报销。");
  expect(posts().at(-1)!.text).not.toContain("私下");
});

// D939 (C): hel 2026-12-09, the owner's Go on a card in Ducter carried the release on, and the
// thread never heard it. An answer the owner gives in Ducter is said there, once per answer: the
// option's label, or the reply's first line; an answer Ducter gave for them says nothing.
test("the owner's answer in Ducter is said in the run's thread, once per answer", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费，发票在附件", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1); // the ack
  const card = (decisionId: string, extra: Record<string, unknown> = {}) =>
    rig!.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId, taskId: "t_exp1", question: "标记为已付？", goLabel: "标记已付", defaultOption: "hold", ...extra } } as never);
  const answer = (decisionId: string, option: "go" | "hold" | "reply", by: string, text?: string) =>
    rig!.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by, ...(text ? { text } : {}) } } as never);
  card("d_go");
  answer("d_go", "go", "user");
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "wey-gu 在 Ducter 里回了：标记已付" });
  // The same answer seen again is not said twice.
  answer("d_go", "go", "user");
  // A Go Ducter gave on their standing word, or a default, says nothing here.
  card("d_said");
  answer("d_said", "go", "said");
  card("d_def");
  answer("d_def", "hold", "default");
  await new Promise((r) => setTimeout(r, 80));
  expect(posts()).toHaveLength(2);
  // Hold says the card's own Hold words (or 先不用); a reply its first line, cut at 120.
  card("d_hold", { holdLabel: "先别付" });
  answer("d_hold", "hold", "user");
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("wey-gu 在 Ducter 里回了：先别付");
  card("d_reply");
  answer("d_reply", "reply", "user", `\n${"金额对不上".repeat(30)}\n第二行`);
  await waitFor(() => posts().length === 4);
  const line = posts().at(-1)!.text as string;
  expect(line.startsWith("wey-gu 在 Ducter 里回了：金额对不上")).toBe(true);
  expect([...line.slice("wey-gu 在 Ducter 里回了：".length)]).toHaveLength(120);
  expect(line.endsWith("…")).toBe(true);
  expect(line).not.toContain("第二行");
  // D1018: answered by the owner's own word in this thread: said as what it went by, never "in Ducter".
  card("d_thread");
  rig.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_thread", option: "go", by: "user", thread: { said: "可以，标吧", messageId: "bound-slack-x" } } } as never);
  await waitFor(() => posts().length === 5);
  expect(posts().at(-1)!.text).toBe("照 wey-gu 在这里的回复：标记已付");
  // A card of a task that isn't an Auto's run is not the thread's.
  rig.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_other", taskId: "t_mine", question: "推送？", goLabel: "推送", defaultOption: "hold" } } as never);
  answer("d_other", "go", "user");
  // The task's question after the owner's answer is still said (the line is not the task's own words).
  rig.log.append({ stream: "task:t_exp1", origin: "task", kind: "report", body: { taskId: "t_exp1", state: "needs_input", summary: "等", questions: [{ id: "q9", text: "发票抬头是公司吗？", blocking: true, reversible: true }], evidence: [] } } as never);
  await waitFor(() => posts().length === 6);
  expect(posts().at(-1)!.text).toBe("发票抬头是公司吗？");
});

// mem-release 0.10.135 (hel 2026-12-10, research/314): the partner answered two of the run's cards
// with a message built from the owner's words in the thread, and the thread heard 「wey-gu 在 Ducter
// 里回了：…」 although wey-gu had said nothing in Ducter. A partner's reply is the owner's Ducter's.
test("a card the partner answered is said as the owner's Ducter, never as the owner", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  const root = rig.sl.inChannel("USTRANGE1", "上周出差的打车费，发票在附件", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1); // the ack
  rig.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_p", taskId: "t_exp1", question: "在现有账户上升级？", goLabel: "升级", defaultOption: "go" } } as never);
  rig.log.append({ stream: "channel", origin: "partner", kind: "decision_resolved", body: { decisionId: "d_p", option: "reply", by: "user", text: "按线程里说的，在现有账户里测。" } } as never);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "wey-gu 的 Ducter 按 wey-gu 之前说过的回：按线程里说的，在现有账户里测。" });
  expect(posts().at(-1)!.text).not.toContain("在 Ducter 里回了");
  // The owner's own reply in Ducter is still said as theirs.
  rig.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_u", taskId: "t_exp1", question: "标记为已付？", goLabel: "标记已付", defaultOption: "hold" } } as never);
  rig.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_u", option: "go", by: "user" } } as never);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("wey-gu 在 Ducter 里回了：标记已付");
});

test("the owner's answer is said in the thread's language", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("USTRANGE1", "Taxi to the airport last Tuesday, the receipt is attached", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1);
  rig.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_en", taskId: "t_exp1", question: "Mark it paid?", goLabel: "Mark paid", defaultOption: "hold" } } as never);
  rig.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_en", option: "hold", by: "user" } } as never);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)!.text).toBe("wey-gu answered in Ducter: Not now");
});

test("D893: a post's picture opens the Auto's task with it, as a person's own picture goes with a brief", async () => {
  const { rig, opened } = setup({ keep: true });
  await rig.linked("slack");
  const shot = new Uint8Array(64);
  shot.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 2, 128, 0, 0, 1, 224]);
  rig.sl.fileInChannel("UKAI00001", "<@UBOT> 报销：打车票", { id: "F0TAXI001", name: "taxi.png", bytes: shot }, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(opened[0]!.media?.map((m) => m.type)).toEqual(["image/png"]);
  expect(opened[0]!.brief).toContain("附了一张图「taxi.png」");
});

// D1046 (hel, 2026-12-15): the owner asked their own release Auto in its channel; the brief said
// "that is the user themself" (D1021) but the task was still marked as carrying a chat's words, so
// its gate refused the tags and the website PR its owner asked for, and it waited for hours.
test("the owner's own ask in the channel is the user's own task: no untrusted mark; a teammate's stays marked", async () => {
  const { rig, opened } = setup({ every: true });
  await rig.linked("slack");
  rig.sl.inChannel("UWEY", "发 rc .139 然后尽快 ga", {}, CLAIM);
  await waitFor(() => opened.length === 1);
  expect(opened[0]!.untrusted).toBeUndefined();
  expect(opened[0]!.brief).toContain("that is the user themself, the Auto's owner");
  rig.sl.inChannel("USTRANGE1", "报销：午饭 120 元", {}, CLAIM);
  await waitFor(() => opened.length === 2);
  expect(opened[1]!.untrusted).toEqual({ from: ["chat"] });
  expect(opened[1]!.brief).toContain("They are not the user");
});
