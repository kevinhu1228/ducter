// D939 (2026-12-09, mem-release's website patch). In #release the owner (Siwei, his own linked
// account) wrote 「网站 pr 部署等后续工作都直接做掉吧」 in the run's thread. The task's patch for
// nowledge-co/nowledge-labs-website was ready but its push list didn't cover that repository. Then:
// the partner asked the owner in Ducter whether to open the PR, and the thread heard nothing; the
// thread never said which push line the Auto's file needed; and the second reader judged the result
// against the first ask (an rc) and the wrong person's say. Against the fake Slack and the fake clock.
import { afterEach, expect, test } from "bun:test";
import { pushLineNeeded, runThreadWords, type Bodies, type Helper } from "@ducter/protocol";
import { createChannelBind, type ChannelBind } from "../src/channel-bind.ts";
import { createChannelDoor, type ChannelDoor } from "../src/channel-door.ts";
import { lookPrompt, checkPrompt } from "../src/fresh-look.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { channelRig, waitFor } from "./channels-rig.ts";

const RELEASE = "C0RELEASE";
const CHANNELS_MD = `| Channel | Channel id | Feeds inbox | Auto |
|---|---|---|---|
| #release | \`${RELEASE}\` | \`mem-release\` | \`auto/mem-release.md\` |
`;
const COLLEAGUE = "UKAI00001";
const ALLOW = ["nowledge-co/mem refs/heads/release/*", "nowledge-co/mem refs/tags/v*-rc*"];

let stops: (() => void)[] = [];
afterEach(() => {
  for (const s of stops.reverse()) s();
  stops = [];
});

function setup() {
  const rig = channelRig({ slackChannels: { [RELEASE]: "release" }, slackNames: { [COLLEAGUE]: "Kai" } });
  const helper: Helper = { id: "h_rel", name: "mem-release", about: "Cut a Nowledge Mem release.", brief: "Each request in #release is one release.", persona: "default", agentId: "a1", state: "on", createdAt: "2026-12-08T00:00:00Z", mem: "ready" };
  const handoffs: Handoffs = createHandoffs({ log: rig.log, helper: (id) => (id === helper.id ? helper : undefined), now: () => rig.clock.now() });
  const needs: { taskId: string; at: { dir: string; branch: string } }[] = [];
  let bind: ChannelBind | undefined;
  const door: ChannelDoor = createChannelDoor({
    log: rig.log,
    now: () => rig.clock.now(),
    lang: () => "zh",
    helper: (id) => (id === helper.id ? helper : undefined),
    runner: () => ({ openTask: async () => ({ taskId: "t_rel1" }) }),
    handoffs: () => handoffs,
    post: (id, text) => bind!.reply(id, text),
    owner: () => "wey-gu",
    // As core wires it: the clone's origin, against the Auto's applied push list.
    pushNeed: async (taskId, at) => (needs.push({ taskId, at }), pushLineNeeded(ALLOW, "nowledge-co/nowledge-labs-website", `refs/heads/${at.branch}`)),
  });
  bind = createChannelBind({
    self: (svc) => rig.hub.linkedId(svc),
    dataDir: rig.dir,
    log: rig.log,
    now: () => 1_700_000_000_000,
    lang: () => "zh",
    handoffs,
    local: (inbox) => (inbox === "mem-release" ? { helper: helper.id, title: "mem-release", owner: "wey-gu", about: helper.about } : undefined),
    tellTask: async () => true,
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
  return { rig, door, posts, needs };
}

const settle = () => new Promise((r) => setTimeout(r, 80));

async function started() {
  const s = setup();
  await s.rig.linked("slack");
  const root = s.rig.sl.inChannel(COLLEAGUE, "<@UBOT> 发个 0.10.133 的 rc", {}, RELEASE);
  await waitFor(() => s.posts().length === 1); // the ack
  return { ...s, root, OWNER: s.rig.hub.linkedId("slack")! };
}

test("the thread's later words are read with who said them and whether it is the owner's own account", async () => {
  const { rig, root, OWNER } = await started();
  rig.sl.inChannel(COLLEAGUE, "rc 验证过了", { thread_ts: root }, RELEASE);
  rig.sl.inChannel(OWNER, "网站 pr 部署等后续工作都直接做掉吧", { thread_ts: root }, RELEASE);
  const words = () => runThreadWords(rig.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 500 }), "t_rel1");
  await waitFor(() => words().length === 2);
  expect(words().map(({ who, owner, text }) => ({ who, owner, text }))).toEqual([
    { who: "Kai", owner: false, text: "rc 验证过了" },
    { who: expect.any(String), owner: true, text: "网站 pr 部署等后续工作都直接做掉吧" },
  ]);
  // The first ask is the brief's, never one of the later words; another task's thread is none of them.
  expect(runThreadWords(rig.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 500 }), "t_other")).toEqual([]);
});

test("the partner's question about a run is said in its thread as waiting on the owner, once; the owner's answer in Ducter is said there too", async () => {
  const { rig, door, posts, root } = await started();
  const Q = "Mem 0.10.133 正式版已发布；要用这份官网发布日期补丁开 PR 送审吗？";
  // The partner's own card carries no taskId (its Go answers the partner).
  rig.log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "d_p1", question: Q, goLabel: "开 PR", defaultOption: "hold", reversible: false } } as never);
  expect(await door.partnerAsked("t_rel1", "d_p1", Q)).toBe(true);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: `在等 wey-gu 在 Ducter 里确认：${Q}` });
  // Once per card; a task that isn't an Auto's run has no thread.
  expect(await door.partnerAsked("t_rel1", "d_p1", Q)).toBe(false);
  expect(await door.partnerAsked("t_mine", "d_p2", Q)).toBe(false);
  rig.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_p1", option: "go", by: "user" } } as never);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("wey-gu 在 Ducter 里回了：开 PR");
  // The relays are not the task's own words: its next question is still said.
  rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state: "needs_input", summary: "等", questions: [{ id: "q9", text: "部署哪个环境？", blocking: true, reversible: true }], evidence: [] } } as never);
  await waitFor(() => posts().length === 4);
  expect(posts().at(-1)!.text).toBe("部署哪个环境？");
});

test("a push the Auto's file doesn't cover: the thread says the one line the file needs", async () => {
  const { rig, posts, root, needs } = await started();
  const GATE = "推送 nowledge-labs-website 的 release/0.10.133 分支（官网发布日期补丁）？";
  rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state: "needs_input", summary: "补丁好了", questions: [{ id: "web", text: GATE, blocking: true, reversible: false, step: "branch_push", repoDir: "website", branch: "release/0.10.133" }], evidence: [] } } as never);
  await waitFor(() => posts().length === 2);
  expect(needs).toEqual([{ taskId: "t_rel1", at: { dir: "website", branch: "release/0.10.133" } }]);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: `在等 wey-gu 确认：${GATE}\nwey-gu 在这里回一句就行，在 Ducter 里点也可以。\n要它自己推，Auto 文件的 push 里需要这一行：\`nowledge-co/nowledge-labs-website refs/heads/release/*\`` });
  // A question that names no clone says nothing of the file.
  rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state: "needs_input", summary: "等", questions: [{ id: "web2", text: "推送？", blocking: true, reversible: false, step: "branch_push" }], evidence: [] } } as never);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe("在等 wey-gu 确认：推送？\nwey-gu 在这里回一句就行，在 Ducter 里点也可以。");
  await settle();
  expect(needs).toHaveLength(1);
});

test("D946 with the push line: Ducter's push gate is said once (the line it needs), with the file's link; another stop keeps its own words", async () => {
  const { rig, posts, root } = await started();
  const GATE = "推送 nowledge-labs-website 的 release/0.10.133 分支？";
  const LINK = "https://github.com/nowledge-co/flow/blob/c0ffee/auto/mem-release.md#L9";
  const stop = { kind: "push_gate", keepId: "k1", title: "Mem release", ref: "refs/heads/release/0.10.133", link: LINK };
  rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state: "needs_input", summary: "补丁好了", questions: [{ id: "web", text: GATE, blocking: true, reversible: false, step: "branch_push", repoDir: "website", branch: "release/0.10.133" }], evidence: [], stop } } as never);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: `在等 wey-gu 确认：${GATE}\nwey-gu 在这里回一句就行，在 Ducter 里点也可以。\n要它自己推，Auto 文件的 push 里需要这一行：\`nowledge-co/nowledge-labs-website refs/heads/release/*\`\n${LINK}` });
  expect(posts().at(-1)!.text).not.toContain("卡在");
  // A push with no clone named: no needed line, so the stop's own sentence says it.
  rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state: "needs_input", summary: "等", questions: [{ id: "web2", text: "推送？", blocking: true, reversible: false, step: "branch_push" }], evidence: [], stop } } as never);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)!.text).toBe(`在等 wey-gu 确认：推送？\nwey-gu 在这里回一句就行，在 Ducter 里点也可以。\n卡在 Ducter 的推送关卡：Auto 文件的 push 里没有 release/0.10.133\n${LINK}`);
});

test("the push line: none when the list covers it or none could; a branch under a folder is named by its folder", () => {
  expect(pushLineNeeded(ALLOW, "nowledge-co/mem", "refs/heads/release/0.10.133")).toBeUndefined();
  expect(pushLineNeeded(ALLOW, "Nowledge-Co/Mem", "refs/tags/v0.10.133-rc1")).toBeUndefined();
  expect(pushLineNeeded(ALLOW, "nowledge-co/nowledge-labs-website", "refs/heads/release/0.10.133")).toBe("nowledge-co/nowledge-labs-website refs/heads/release/*");
  expect(pushLineNeeded(ALLOW, "nowledge-co/nowledge-labs-website", "refs/heads/date-patch")).toBe("nowledge-co/nowledge-labs-website refs/heads/date-patch");
  expect(pushLineNeeded(ALLOW, "nowledge-co/mem", "refs/heads/main")).toBeUndefined();
});

test("the second reader weighs the thread's latest words, the owner's marked as theirs, not only the first ask", () => {
  const thread = [
    { who: "Kai", owner: false, text: "rc 验证过了", at: "" },
    { who: "Siwei", owner: true, text: "网站 pr 部署等后续工作都直接做掉吧", at: "" },
  ];
  const base = { asked: "发个 0.10.133 的 rc", summary: "官网发布日期补丁已推送，PR 已开。", lang: "zh" as const };
  for (const p of [lookPrompt({ ...base, thread }), checkPrompt({ ...base, thread, found: ["只要 rc，不该动官网"] })]) {
    expect(p).toContain("Later, in the thread, Siwei (the Auto's owner: the person themself) said: 网站 pr 部署等后续工作都直接做掉吧");
    expect(p).toContain("Later, in the thread, Kai said: rc 验证过了");
    expect(p).toContain("Read the request as its latest words there");
    // The words stay inside the fence, as data.
    expect(p.indexOf("网站 pr")).toBeGreaterThan(p.indexOf("<asked>"));
  }
  // Any other task: as before, no thread rule.
  expect(lookPrompt(base)).not.toContain("in the thread");
});
