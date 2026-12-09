// D939 (D): an Auto's run keeps one task. hel 2026-12-09: mem-release's run (opened by the channel
// door for 「Siwei 在 #release：再发一个 rc 吧」) waited on a push; in the owner's conversation the partner
// opened a second task for the branch and tags, the run ended itself, and the thread heard nothing.
// task_open now refuses work that is plainly the run's (the words name it, or the turn is on it), and
// weighs the first open once while a run is on hand: the model judges, code keeps the one task.
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, TaskCard } from "../../protocol/src/index.ts";
import { createPartner } from "../src/partner.ts";
import { FakeClock, fakeCore, fakeRunner, type Script } from "./fakes.ts";

const RUN = "t_rel";
const TITLE = "Siwei 在 #release：再发一个 rc 吧";

function setup(script: Script) {
  const clock = new FakeClock();
  const fc = fakeCore(clock, mkdtempSync(join(tmpdir(), "ducter-auto-run-")));
  const fr = fakeRunner(script);
  fr.bindCards(fc.cards);
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: () => {} });
  const user = (text: string, more: Partial<Bodies["user_msg"]> = {}) => partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text, ...more } }));
  return { fc, fr, partner, user, clock };
}

/** The door's run: its card, and its claim on the bound post (how the Log knows it is an Auto's). */
function seedRun(fc: ReturnType<typeof fakeCore>, clock: FakeClock, attention: TaskCard["attention"] = "needs_you") {
  const at = new Date(clock.now()).toISOString();
  fc.cards.set(RUN, { taskId: RUN, title: TITLE, project: "", place: { kind: "none", device: "local" }, harness: "codex", attention, residency: "parked", openedAt: at, updatedAt: at } as TaskCard);
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: { direction: "out", messageId: "bound-out-1", helper: "h_rel", taskId: RUN, inReplyTo: "bound-1", to: "Siwei (#release)", text: "收到，我是 wey-gu 的 mem-release。", sentAt: at, state: "sent" } as Bodies["bridge_msg"] });
}

const OPEN = { title: "建 rc 分支和 tag", brief: "用户原话：帮我把 rc 的分支和 tag 建一下", place: { kind: "repo", repoPath: "~/dev/nowledge-mem" } };

test("with a run on hand, the first open is weighed once: carried on, the run's task gets it and nothing opens", async () => {
  let first: unknown;
  const { fc, fr, partner, user, clock } = setup(async (_i, s) => {
    s.say("我让它把分支和 tag 建了。");
    first = await fc.callTool("task_open", OPEN);
    await fc.callTool("task_send", { taskId: RUN, text: "用户让你把 rc 的分支和 tag 建了" });
    s.end();
  });
  seedRun(fc, clock);
  user("帮我把 rc 的分支和 tag 建一下");
  await partner.idle();
  expect(first).toMatchObject({ ok: false });
  const error = String((first as { error: string }).error);
  expect(error).toContain(`task ${RUN} "${TITLE}"`);
  expect(error).toContain("asked by Siwei (#release)");
  expect(error).toContain("task_send");
  expect(fr.opened).toHaveLength(0);
  expect(fr.sent.map((x) => x.taskId)).toEqual([RUN]);
});

test("separate work opens on the second call", async () => {
  const { fc, fr, partner, user, clock } = setup(async (_i, s) => {
    s.say("我去查。");
    const r = (await fc.callTool("task_open", { title: "牙医", brief: "约下周二的牙医", place: { kind: "browser" } })) as { ok: boolean };
    if (!r.ok) await fc.callTool("task_open", { title: "牙医", brief: "约下周二的牙医", place: { kind: "browser" } });
    s.end();
  });
  seedRun(fc, clock);
  user("帮我约下周二的牙医");
  await partner.idle();
  expect(fr.opened.map((o) => o.title)).toEqual(["牙医"]);
});

test("work that names the run is refused every time: never a second task for it", async () => {
  const tries: unknown[] = [];
  const { fc, fr, partner, user, clock } = setup(async (_i, s) => {
    s.say("好。");
    const named = { ...OPEN, brief: `接着 ${RUN} 的发布：建 rc 分支和 tag` };
    tries.push(await fc.callTool("task_open", named));
    tries.push(await fc.callTool("task_open", named));
    s.end();
  });
  seedRun(fc, clock);
  user("帮我把 rc 的分支和 tag 建一下");
  await partner.idle();
  expect(tries).toHaveLength(2);
  for (const r of tries) expect(String((r as { error: string }).error)).toStartWith(`Not opened: this is the work of task ${RUN}`);
  expect(fr.opened).toHaveLength(0);
});

test("a reply to the run's card is on the run: refused, even on the second call", async () => {
  const tries: unknown[] = [];
  const { fc, fr, partner, user, clock } = setup(async (_i, s) => {
    s.say("好。");
    tries.push(await fc.callTool("task_open", OPEN));
    tries.push(await fc.callTool("task_open", OPEN));
    s.end();
  });
  seedRun(fc, clock);
  const at = new Date(clock.now()).toISOString();
  user("你来建吧", { reply: { seq: 1, from: "partner", kind: "task", quote: TITLE, ts: at, taskIds: [RUN] } });
  await partner.idle();
  for (const r of tries) expect(String((r as { error: string }).error)).toContain("Never a second task for it");
  expect(fr.opened).toHaveLength(0);
});

test("a run that ended long ago weighs nothing: the task opens at once", async () => {
  const { fc, fr, partner, user, clock } = setup(async (_i, s) => {
    s.say("我去建。");
    await fc.callTool("task_open", OPEN);
    s.end();
  });
  seedRun(fc, clock, "done");
  clock.advance(7 * 3_600_000);
  user("帮我把 rc 的分支和 tag 建一下");
  await partner.idle();
  expect(fr.opened.map((o) => o.title)).toEqual([OPEN.title]);
});

test("a word to an ended run takes it up again, and its thread hears its next outcome (D934)", async () => {
  const reopened: string[] = [];
  const { fc, fr, partner, user, clock } = setup(async (_i, s) => {
    s.say("我让它接着把 tag 打了。");
    await fc.callTool("task_send", { taskId: RUN, text: "把 tag 打了" });
    s.end();
  });
  (fc.core as { channelDoor?: unknown }).channelDoor = { taskOf: (id: string | undefined) => (id === RUN ? { messageId: "bound-1", helper: "h_rel" } : undefined), reopened: (id: string) => reopened.push(id) };
  seedRun(fc, clock, "done");
  user("让它把 tag 打了");
  await partner.idle();
  expect(fr.sent.map((x) => x.taskId)).toEqual([RUN]);
  expect(reopened).toEqual([RUN]);
});
