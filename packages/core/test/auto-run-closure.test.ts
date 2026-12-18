// The closure test for an Auto's run (D939; research/304, mem-release's first live run).
//
// If this fails, a change has put something a run needs back into the owner's private Ducter.
//
// The property: everything a run needs is said in the thread it was asked in. Nothing needs the
// owner's own Ducter except a step the Auto's file doesn't cover, and that step is said in the thread
// as waiting on the owner. A release-shaped run is walked here with fakes only (the fake Slack, the
// fake clock, a fake runner, a fake GitHub; the second test runs the real runner with a fake harness):
// a colleague asks in #release, the plan is asked and an
// approver oks it in the thread, the run stops and says why, the owner answers from their own linked
// chat account, a push only the owner can allow is said as waiting on them, the push the Auto's file
// names needs no one, and the outcome lands in the thread. Each assertion names the research/304 row
// it guards (#n).
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, Helper, KeepBody, LogEvent } from "@ducter/protocol";
import type { HandoffBody } from "@ducter/protocol/src/handoff.ts";
import { createChannelBind, type ChannelBind } from "../src/channel-bind.ts";
import { createChannelDoor, type ChannelDoor } from "../src/channel-door.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore, triggersPartner } from "../src/core.ts";
import { createAutoGit } from "../src/auto-git.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { ghSpecReader } from "../src/keep-specs.ts";
import { createRunner } from "../../runner/src/index.ts";
import { ensureGate } from "../../runner/src/push-gate.ts";
import { channelRig, waitFor } from "./channels-rig.ts";
import { fakeGitHubWorld } from "./fixtures/fake-github.ts";
import { tempDir } from "./helpers.ts";

const RELEASE = "C0RELEASE";
const CHANNELS_MD = `| Channel | Channel id | Feeds inbox | Auto |
|---|---|---|---|
| #release | \`${RELEASE}\` | \`mem-release\` | \`auto/mem-release.md\` |
`;
const COLLEAGUE = "UKAI00001";
const APPROVER = "ULIN00001";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function setup() {
  const rig = channelRig({ slackChannels: { [RELEASE]: "release" }, slackNames: { [COLLEAGUE]: "Kai", [APPROVER]: "Lin" } });
  const helper: Helper = { id: "h_rel", name: "mem-release", about: "Cut a Nowledge Mem release: plan, an approver's ok, rc, verify, GA.", brief: "Each request in #release is one release.", persona: "default", agentId: "a1", state: "on", createdAt: "2026-12-08T00:00:00Z", mem: "ready" };
  const told: { taskId: string; text: string }[] = [];
  const opened: { brief: string; untrusted?: { from: string[] } }[] = [];
  const handoffs: Handoffs = createHandoffs({ log: rig.log, helper: (id) => (id === helper.id ? helper : undefined), now: () => rig.clock.now() });
  let bind: ChannelBind | undefined;
  const door: ChannelDoor = createChannelDoor({
    log: rig.log,
    now: () => rig.clock.now(),
    lang: () => "zh",
    helper: (id) => (id === helper.id ? helper : undefined),
    runner: () => ({ openTask: async (input) => (opened.push(input), { taskId: "t_rel1" }) }),
    handoffs: () => handoffs,
    post: (id, text) => bind!.reply(id, text),
    owner: () => "wey-gu",
  });
  bind = createChannelBind({
    // D939 (G): the person's own chat account is the one they linked, as core wires it.
    self: (svc) => rig.hub.linkedId(svc),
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
  return { rig, door, handoffs, told, opened };
}

const envOf = (text: string) => JSON.parse(/```json\n([\s\S]*)\n```/.exec(text)![1]!);
const settle = () => new Promise((r) => setTimeout(r, 80));

test("a release asked in its thread runs to done in that thread; the owner's own conversation gets no message, and no card not also said there", async () => {
  const { rig, door, handoffs, told, opened } = setup();
  await rig.linked("slack");
  const OWNER = rig.hub.linkedId("slack")!;
  expect(OWNER).toBeTruthy();
  const posts = () => rig.sl.sent("chat.postMessage").filter((p) => p.channel === RELEASE);
  const report = (state: Bodies["report"]["state"], summary: string, questions: unknown[] = []) =>
    rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state, summary, questions, evidence: [] } } as never) as LogEvent<"report">;
  // What the owner's own conversation could show: their words, the partner's words, a card.
  const ownerSide = () => rig.log.read({ stream: "channel", kinds: ["user_msg", "ai_msg", "decision"], limit: 500 });
  const before = ownerSide().length;

  // 1. A colleague (not the owner) asks the Auto in #release: one task opens, the thread hears who took it.
  const root = rig.sl.inChannel(COLLEAGUE, "<@UBOT> 发个 0.10.133 的 rc", {}, RELEASE);
  await waitFor(() => opened.length === 1);
  await waitFor(() => posts().length === 1);
  expect(opened[0]).toMatchObject({ untrusted: { from: ["chat"] } });
  expect(posts()[0]).toMatchObject({ thread_ts: root, text: "我是 wey-gu 的 mem-release，这件我接了：「发个 0.10.133 的 rc」" });
  const item = rig.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 50 }).find((e) => (e.body as Bodies["bridge_msg"]).binding)!;
  // #2: the colleague's ask is the Auto's work, never a wake of the owner's partner.
  expect(triggersPartner(item)).toBe(false);
  expect(handoffs.byMessage((item.body as Bodies["bridge_msg"]).messageId)).toMatchObject({ state: "taken", taskId: "t_rel1" });

  // 2. The task asks for the plan's ok: the question is said in the thread (#2, D939 B).
  const PLAN = "计划：从 main 切 release/0.10.133，打 v0.10.133-rc1，验证四个平台。批准请在这条上点 :ok:";
  report("needs_input", "等批准", [{ id: "plan", text: PLAN, blocking: true, reversible: true }]);
  await waitFor(() => posts().length === 2);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: PLAN });
  // #2: the same question reported again is said once.
  report("needs_input", "等批准", [{ id: "plan", text: PLAN, blocking: true, reversible: true }]);
  await settle();
  expect(posts()).toHaveLength(2);
  // (D939's rule lets the owner's Ducter mirror a question, never instead of the thread; whether a
  // question or a stop the thread already holds should wake the owner's partner is the todo below.)

  // 3. An approver reacts :ok: on the Auto's own plan post: the task is told it is on its message (#7, #598).
  rig.sl.reacts(APPROVER, RELEASE, rig.sl.lastTs(), "ok");
  await waitFor(() => told.length === 1);
  expect(told[0]!.taskId).toBe("t_rel1");
  expect(envOf(told[0]!.text)).toMatchObject({ kind: "follow-up", reaction: "ok", from: { slack_user_id: APPROVER }, slack: { on_your_message: PLAN } });
  // #3: an approver is not the owner.
  expect(envOf(told[0]!.text).from.is_owner).toBeUndefined();

  // 4. The task stops on its own ("waiting on the build"): said in the thread once (#4, D939 E).
  const WHY = "rc 的构建还没跑完，等构建";
  report("blocked", WHY);
  await waitFor(() => posts().length === 3);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: `先停在这儿：${WHY}` });
  report("blocked", WHY);
  await settle();
  expect(posts()).toHaveLength(3);

  // 5. The owner answers in the thread from their own linked account: said to the task as the owner (#3, D939 G).
  rig.sl.inChannel(OWNER, "构建好了，继续", { thread_ts: root }, RELEASE);
  await waitFor(() => told.length === 2);
  expect(envOf(told[1]!.text)).toMatchObject({ kind: "follow-up", from: { slack_user_id: OWNER, is_owner: true }, text: "构建好了，继续" });
  expect(told[1]!.text.split("\n")[0]).toContain("（wey-gu 本人）");
  // #3: the owner's words in a bound thread are the Auto's thread, not a message to their partner.
  expect(rig.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 200 }).filter((e) => (e.body as Bodies["bridge_msg"]).binding).every((e) => !triggersPartner(e))).toBe(true);

  // 6. A push the Auto's file doesn't cover (Ducter's push gate, D780): said in the thread as waiting
  //    on the owner (#2, #6; D939 B/E). The push the file names needs no question: the second test.
  const GATE = "推送 main 上的 CHANGELOG 修改？";
  report("needs_input", "等推送确认", [{ id: "push-main", text: GATE, blocking: true, reversible: false, step: "branch_push" }]);
  await waitFor(() => posts().length === 4);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: `在等 wey-gu 确认：${GATE}\nwey-gu 在这里回一句就行，在 Ducter 里点也可以。` });

  // 7. The approver's second ok, in the thread (the policy's ok for GA), reaches the task (#7).
  //    (A word in is needed before the done today: see the D939 B todo below.)
  rig.sl.inChannel(APPROVER, "rc1 验证过了，可以发 GA", { thread_ts: root }, RELEASE);
  await waitFor(() => told.length === 3);
  expect(envOf(told[2]!.text)).toMatchObject({ kind: "follow-up", from: { slack_user_id: APPROVER }, text: "rc1 验证过了，可以发 GA" });

  // 8. Done: the outcome is posted in the thread (#2), the record ends, no one is woken.
  const OUT = "0.10.133 已发布：rc1 四个平台验证通过，GA 已打 tag。";
  const done = report("done", OUT);
  expect(door.wakes(done)).toBe(false);
  await waitFor(() => posts().length === 5);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: OUT });
  await waitFor(() => handoffs.ofHelper("h_rel")[0]?.state === "done");

  // The whole run: every word it said went into the one thread it was asked in (#2, #4).
  expect(posts().every((p) => p.thread_ts === root)).toBe(true);
  // And the owner's own conversation: no message from any of it (#2, #4, #8). The only cards are the
  // task's questions, each one also said in the thread, so nothing is only in the owner's Ducter (#2);
  // the gate's is the one the owner must answer there (#6). The plan's card standing although the
  // approver answered it in the thread is the D939 B todo below.
  const side = ownerSide().slice(before);
  expect(side.filter((e) => e.kind !== "decision")).toEqual([]);
  expect(rig.userMsgs()).toEqual([]);
  const said = posts().map((p) => p.text);
  for (const e of side) expect(said.some((t) => t.includes((e.body as Bodies["decision"]).question))).toBe(true);
  expect(side.some((e) => (e.body as Bodies["decision"]).question === GATE)).toBe(true);
});

// ---------- D939 A: the push the Auto's file names reaches the task, and needs no question ----------

const REPO = "nowledge-co/flow";
const PATH = "auto/mem-release.md";
const START = Date.parse("2026-12-09T09:00:00Z");
const ALLOW = "nowledge-co/mem refs/heads/release/*";
const AUTO_FILE = `---
auto: 1
title: Mem release
owner: wey-gu
task: each-item
runs-on: wey-gu
inbox: mem-release
ducter:
  agent: codex
  push:
    - ${ALLOW}
---

Each request in #release is one release: plan it in the thread, and cut it once an approver says ok.
`;

test("the Auto's file names a push: a task the door opens for it gets the list in its env, and the hook lets that ref through without asking (#6, D939 A)", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(START);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  writeFileSync(join(t.dir, "device-name"), "hel");
  const core = startCore({
    dataDir: t.dir,
    port: 0,
    batchMs: 5,
    clock,
    keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(github.gh), specGit: createAutoGit({ gh: github.gh, clock }), specEveryMs: 3_600_000 },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }], kind: async () => "laptop" },
  });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  // The real runner on the real core; only the harness is a fake that records what it was started with.
  const specs: { env?: Record<string, string> }[] = [];
  const runner = createRunner(core, {
    harness: {
      async start(spec: { env?: Record<string, string> }) {
        specs.push(spec);
        return { id: `s${specs.length}`, canSteer: false, busy: () => false, send: async () => {}, interrupt: async () => {}, close: async () => {}, events: () => ({ [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => {}) }) }) };
      },
    } as never,
  });
  stops.push(() => runner.dispose());
  core.setRunner(runner);

  // The Auto's file, applied on the owner's Go.
  core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
  github.write(PATH, AUTO_FILE, "wey-gu");
  expect((await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true })).ok).toBe(true);
  const start = core.log.read({ stream: "channel", kinds: ["decision"], limit: 50 }).map((e) => e.body as Bodies["decision"]).find((d) => d.question.startsWith("Start"))!;
  core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: start.decisionId, option: "go", by: "user" } } as never);
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
  const k = core.keeps!.all().find((x) => x.title === "Mem release") as KeepBody;
  expect(k.from.kind).toBe("helper");
  const helperId = (k.from as { helperId: string }).helperId;

  // A colleague's post, as the binding hands it to the door: the door opens the Auto's own task.
  const messageId = "bound-closure-1";
  const body = {
    direction: "in",
    messageId,
    helper: helperId,
    agent: "Slack #release",
    text: "Kai 在 #release：发个 0.10.133 的 rc",
    binding: { kind: "act", conversation: `slack:${RELEASE}/1700000000.000100`, who: "Kai", whoId: COLLEAGUE, via: { channel: "#release" } },
    state: "auto",
  } as unknown as Bodies["bridge_msg"];
  const record = { item: { title: "发个 0.10.133 的 rc" } } as unknown as HandoffBody;
  const door = (core as unknown as { channelDoor: ChannelDoor }).channelDoor;
  const taskId = await door.take({ record, body });
  expect(taskId).toBeTruthy();
  await runner.whenStarted(taskId!);
  // #6: the door's task is the Auto's own: it carries the chat's mark (so its pushes meet the gate)
  // and core knows the file's refs for it.
  const env = specs.at(-1)!.env ?? {};
  expect(env.DUCTER_UNTRUSTED).toBe("chat");
  const allow = core.pushAllowFor?.(taskId!);
  expect(allow).toEqual([ALLOW]);
  // The task starts with the file's list (#6): the door opens it for its Auto (forAuto), so the runner
  // knows the list before the door has logged its claim.
  expect(env.DUCTER_PUSH_ALLOW).toBe(ALLOW);

  // The pre-push hook with the file's list: the release branch goes through (no question for the
  // owner); main is still refused (it is the gate's question, said in the thread as waiting on the owner).
  const root = mkdtempSync(join(t.dir, "gate-"));
  const gate = ensureGate(join(root, "data"));
  writeFileSync(join(gate.hooks, "_chain"), "#!/bin/sh\ncat >/dev/null\nexit 0\n", { mode: 0o755 });
  const cwd = mkdtempSync(join(root, "cwd-"));
  const pre = (ref: string) =>
    Bun.spawnSync(["/bin/sh", join(gate.hooks, "pre-push"), "origin", "git@github.com:nowledge-co/mem.git"], {
      cwd,
      env: { PATH: "/usr/bin:/bin", DUCTER_UNTRUSTED: env.DUCTER_UNTRUSTED!, DUCTER_PUSH_ALLOW: allow!.join("\n") },
      stdin: new TextEncoder().encode(`${ref} ${"1".repeat(40)} ${ref} ${"0".repeat(40)}\n`),
    }).exitCode;
  expect(pre("refs/heads/release/0.10.133")).toBe(0);
  expect(pre("refs/heads/main")).not.toBe(0);
  rmSync(root, { recursive: true, force: true });
});

// Still owed in D939 (research/304): each lands here as a step of the walk when it is built.
// Found by this file: the door's task starts without its Auto's pushes. The door logs its claim (the
// bridge_msg core's helper index reads, so keeps' ofTask and pushAllowFor know the task) only after
// openTask returns and the 收到 post is sent; the runner has built the task's env by then.
// Found by this file too: the door logs its own relays of a question or a stop as the task's words
// in the thread (by "task"), so `answered` takes them as the task having spoken there.
test.todo("D939 B (#2): a question the thread can answer (the plan's ok, per the Auto's file) makes no card in the owner's Ducter, or its card closes when the thread answers (on this rig the plan's card has no resolution after the approver's :ok:, and the repeated report made a second card)");
test.todo("D939 E (#4): a stop or question the thread already holds wakes the owner's partner only as a mirror the owner may skip (today door.wakes is true for blocked and needs_input while the item is open)");
test.todo("D939 A (owed): an approver's ok on the Auto's own plan is their Go, code-checked (the approver's id in the file's table, the ok on the plan per #598, the refs matching)");
test.todo("D939 C: an owner's Go given in Ducter is said in the thread");
test.todo("D939 D (#607): the partner never opens a second task for an Auto's run; it tells the run's own task");
test.todo("D939 F: a Ready check that holds a round tells the thread who asked");
test.todo("D939 H: a one-off Go card's words never narrow the file's yes rule; a narrowing is said in the thread");

test("after the door relays a question and a stop, the next stop and the done are still said in the thread with no word in between (#2, #4, D939 B/E)", async () => {
  const { rig, opened } = setup();
  await rig.linked("slack");
  const posts = () => rig.sl.sent("chat.postMessage").filter((p) => p.channel === RELEASE);
  const report = (state: Bodies["report"]["state"], summary: string, questions: unknown[] = []) =>
    rig.log.append({ stream: "task:t_rel1", origin: "task", kind: "report", body: { taskId: "t_rel1", state, summary, questions, evidence: [] } } as never);
  const root = rig.sl.inChannel(COLLEAGUE, "<@UBOT> 发个 0.10.133 的 rc", {}, RELEASE);
  await waitFor(() => opened.length === 1 && posts().length === 1);
  report("needs_input", "等批准", [{ id: "plan", text: "计划：切 rc1", blocking: true, reversible: true }]);
  await waitFor(() => posts().length === 2);
  report("blocked", "等构建");
  await waitFor(() => posts().length === 3);
  // Nobody writes in the thread; the door's own relays are not the task having spoken there.
  report("blocked", "等签名");
  await waitFor(() => posts().length === 4);
  report("done", "rc1 已发布。");
  await waitFor(() => posts().length === 5);
  expect(posts().at(-1)).toMatchObject({ thread_ts: root, text: "rc1 已发布。" });
});
