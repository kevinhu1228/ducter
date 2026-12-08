// D-PENDING-CONTEXTREF: a PR a task only cites is context, never a thing it holds. hel, 2026-12-08:
// the mem-release Auto's item "Siwei 在 #release：再发一个 rc 吧" (task e3etwdbx) posted its plan for
// 0.10.133-rc1 and waited for the approver's :ok:. Its `report_to_main` (state blocked) cited the
// version bump PR nowledge-co/mem#13018, merged hours before, as evidence ("已合并的 0.10.133 版本号
// PR"). The holdings path collected every PR in a task's last report evidence as one it holds; its
// hourly read found #13018 merged, wrote an owned_news for it, and ended the task: "#13018 已合并，这件
// 结束。". Two minutes later the :ok: arrived as a follow-up; its task was over, so it went to the door
// reader as a new round, which read a bare reaction as not work and dropped it. A fake gh with
// GitHub's answer shapes (synthetic data), a fake clock, a fake runner.
import { afterEach, describe, expect, test } from "bun:test";
import type { Bodies, OpenInput, Runner, TaskCard } from "@ducter/protocol";
import type { Exec } from "@ducter/protocol/src/checks-run.ts";
import { startCore } from "../src/core.ts";
import { FakeClock } from "../src/clock.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const BUMP = "nowledge-co/mem#13018";
const BUMP_URL = "https://github.com/nowledge-co/mem/pull/13018";
const RELEASE = "C0BQZJ7HU87";
const ROOT = "1796745049.951879";

type St = "open" | "merged" | "closed";
/** A tiny GitHub over a mutable map: owner/repo#n → its state, answered as gh api --jq would. */
function fakeGh(prs: Map<string, St>): Exec {
  return async (argv) => {
    const path = argv[2] ?? "";
    const out = (v: unknown) => ({ exitCode: 0, stdout: JSON.stringify(v) });
    const pr = /^repos\/([^/]+\/[^/]+)\/(pulls|issues)\/(\d+)$/.exec(path);
    if (pr) {
      const s = prs.get(`${pr[1]}#${pr[3]}`);
      if (!s) return { exitCode: 1, stdout: "not found" };
      return out({ head: "e61630747e56d41c02ac913532e9b5c84e8f87b9", ref: "bump", title: `PR ${pr[3]}`, state: s === "open" ? "open" : "closed", merged: s === "merged", draft: false, merge: "clean", awaiting: [] });
    }
    if (/(issues|pulls)\/\d+\/(comments|reviews)/.test(path)) return out([]);
    const commit = /commits\/([0-9a-f]+)\/(check-runs|status)/.exec(path);
    if (commit) return out(commit[2] === "status" ? { state: "success", n: 0, failed: [], pending: [] } : []);
    return { exitCode: 1, stdout: "not found" };
  };
}

function boot(dir: string, prs: Map<string, St>) {
  const clock = new FakeClock(Date.parse("2026-12-08T15:51:00Z"));
  const core = startCore({
    dataDir: dir,
    port: 0,
    batchMs: 5,
    clock,
    keeps: { endAsk: async () => ({}) },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }], kind: async () => "laptop" },
    work: { exec: fakeGh(prs) },
  });
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const told: { taskId: string; text: string }[] = [];
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: OpenInput): Promise<TaskCard> {
      const taskId = `item${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title: input.title ?? "item", project: "", place: { kind: "none" }, harness: "codex", brief: input.brief } });
      return core.tasks.get(taskId)!;
    },
    send: async (taskId: string, text: string) => (told.push({ taskId, text }), { delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  stops.push(() => core.stop());
  return { core, clock, told };
}
type Core = ReturnType<typeof boot>["core"];

const sleep = async (n = 30) => {
  for (let i = 0; i < n; i++) await Bun.sleep(2);
};
const seed = (core: Core, taskId: string, title: string) =>
  core.log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title, project: "", place: { kind: "none" }, harness: "codex", brief: "x" } });
const checkpoint = (core: Core, taskId: string, text: string, owns?: string[]) => core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "checkpoint", body: { taskId, text, ...(owns ? { owns } : {}) } });
const plan = (core: Core, taskId: string) =>
  core.log.append({
    stream: `task:${taskId}`,
    origin: "task",
    kind: "report",
    body: {
      taskId,
      state: "blocked",
      summary: "0.10.133-rc1 的计划已发到 #release，正在等 🆗，还没有打 tag 或开始构建。",
      questions: [],
      evidence: [
        { kind: "ci", label: "失败的 nightly 桌面构建", ref: "https://github.com/wey-gu/mem-releases/actions/runs/48069161393" },
        { kind: "url", label: "0.10.132 以来的改动", ref: "https://github.com/nowledge-co/mem/compare/v0.10.132...e61630747e56d41c02ac913532e9b5c84e8f87b9" },
        { kind: "url", label: "已合并的 0.10.133 版本号 PR", ref: BUMP_URL },
      ],
    },
  });
const lines = (core: Core, taskId: string) => core.log.read({ stream: `task:${taskId}`, kinds: ["task_event"], limit: 500 }).map((e) => e.body as Bodies["task_event"]).filter((b) => b.from === "ducter").map((b) => b.text ?? "");
const news = (core: Core, taskId: string) => core.log.read({ stream: `task:${taskId}`, kinds: ["owned_news"], limit: 500 }).map((e) => e.body as Bodies["owned_news"]);
const infos = (core: Core, taskId: string) => core.log.read({ stream: `task:${taskId}`, kinds: ["subject_info"], limit: 500 });

describe("a PR a task only cites is never one it holds (holdings)", () => {
  test("a waiting task whose report cites an already merged PR as evidence: not done, no line, nothing on its card", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const { core } = boot(t.dir, new Map([[BUMP, "merged"]]));
    seed(core, "e3", "Siwei 在 #release：再发一个 rc 吧");
    checkpoint(core, "e3", "计划已发到 #release 线程：0.10.133-rc1（main，版本已 0.10.133，#13018）。等 🆗。");
    plan(core, "e3");
    await sleep();
    core.tasks.setState("e3", "blocked", "warm");
    await core.holdings.sweep();
    await sleep();
    expect(core.tasks.get("e3")!.attention).toBe("blocked");
    expect(lines(core, "e3")).toEqual([]);
    expect(news(core, "e3")).toEqual([]);
    expect(infos(core, "e3")).toHaveLength(0);
    expect(core.tasks.get("e3")!.prs).toBeUndefined();
  });

  test("a PR the task declared but that was already merged when first seen never ends it", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const { core } = boot(t.dir, new Map([[BUMP, "merged"]]));
    seed(core, "e4", "Cut 0.10.133-rc1");
    core.tasks.setState("e4", "blocked", "warm");
    checkpoint(core, "e4", "the version is already bumped", [BUMP]);
    await core.work.owned.sweep();
    await core.holdings.sweep();
    await sleep();
    expect(core.tasks.get("e4")!.attention).toBe("blocked");
    expect(lines(core, "e4").filter((l) => l.includes("这件结束"))).toEqual([]);
  });
});

describe("an inbox Auto's item ends only when the item ends", () => {
  test("its own PR merging (not the item's deliverable) says that PR merged and leaves the item open", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const prs = new Map<string, St>([["nowledge-co/mem#13040", "open"]]);
    const { core } = boot(t.dir, prs);
    const made = core.helpers.make({ name: "mem-release", about: "Mem releases", brief: "Take each release from plan to GA." });
    if (!made.ok) throw new Error(made.error);
    core.keeps.sync();
    const g = core.handoffs.giveLocal({ helper: made.helper, text: "再发一个 rc 吧", fromName: "Siwei" });
    seed(core, "rel", "Siwei 在 #release：再发一个 rc 吧");
    core.handoffs.claim(g.message!.body.messageId, "rel");
    core.tasks.setState("rel", "blocked", "warm");
    // It opened the changelog PR on the way and declared it its own.
    checkpoint(core, "rel", "opened the changelog PR; waiting for the approver's ok", ["nowledge-co/mem#13040"]);
    await core.work.owned.sweep();
    prs.set("nowledge-co/mem#13040", "merged");
    await core.work.owned.sweep();
    await core.holdings.sweep();
    await sleep();
    expect(core.tasks.get("rel")!.attention).not.toBe("done");
    expect(lines(core, "rel")).toEqual(["#13040 已合并。"]);
    expect(core.handoffs.ofTask("rel")?.state).toBe("taken");
  });
});

describe("hel, 2026-12-08, replayed: plan posted, waiting, an already merged context PR, then the approver's :ok:", () => {
  test("the task stays waiting through the hourly read, and the reaction reaches it as its next turn", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const { core, clock, told } = boot(t.dir, new Map([[BUMP, "merged"]]));
    const made = core.helpers.make({ name: "mem-release", about: "Mem releases", brief: "Take each release from plan to GA." });
    if (!made.ok) throw new Error(made.error);
    core.keeps.sync();
    expect(core.channelBind.connect({ chat: RELEASE, channel: "#release", inbox: "mem-release", owner: "wey-gu" }).ok).toBe(true);
    // 15:51 Siwei asks in #release, @-mentioning the bot: the Auto's task opens.
    expect(await core.channelBind.incoming({ kind: "message", chat: RELEASE, ts: ROOT, from: { id: "U0BQ1HNQXHQ", name: "Siwei" }, text: "<@UBOT> 再发一个 rc 吧", addressed: "me" })).toBe(true);
    await sleep();
    const taskId = core.handoffs.all().find((h) => h.to.helper === made.helper.id)?.taskId;
    expect(taskId).toBe("item1");
    // 15:55 its plan is posted; it waits for 🆗.
    checkpoint(core, taskId!, "计划已发到 #release 线程：0.10.133-rc1，RELEASE_SHA e6163074（main，版本已 0.10.133，#13018）。等 release-approver 的 🆗。");
    plan(core, taskId!);
    await sleep();
    core.tasks.setState(taskId!, "blocked", "warm");
    // 16:01 the hourly read.
    clock.advance(6 * 60_000);
    await core.holdings.sweep();
    await sleep();
    expect(core.tasks.get(taskId!)!.attention).toBe("blocked");
    expect(lines(core, taskId!)).toEqual([]);
    // 16:14 Siwei reacts :ok: on the plan: a follow-up, straight into the waiting task.
    clock.advance(13 * 60_000);
    expect(await core.channelBind.incoming({ kind: "reaction", chat: RELEASE, ts: "1796746412.010800", on: ROOT, from: { id: "U0BQ1HNQXHQ", name: "Siwei" }, reaction: "ok" })).toBe(true);
    await sleep();
    const got = told.filter((x) => x.taskId === taskId);
    expect(got).toHaveLength(1);
    expect(got[0]!.text).toContain('"reaction": "ok"');
    expect(core.tasks.get(taskId!)!.attention).not.toBe("done");
  });

  test("an item whose task was ended anyway: the :ok: reopens that same task, never a new one, never judged away", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const { core, told } = boot(t.dir, new Map([[BUMP, "merged"]]));
    const made = core.helpers.make({ name: "mem-release", about: "Mem releases", brief: "Take each release from plan to GA." });
    if (!made.ok) throw new Error(made.error);
    core.keeps.sync();
    core.channelBind.connect({ chat: RELEASE, channel: "#release", inbox: "mem-release", owner: "wey-gu" });
    await core.channelBind.incoming({ kind: "message", chat: RELEASE, ts: ROOT, from: { id: "U0BQ1HNQXHQ", name: "Siwei" }, text: "<@UBOT> 再发一个 rc 吧", addressed: "me" });
    await sleep();
    plan(core, "item1");
    await sleep();
    // What hel's Log shows: the task set done from outside while its item was still open.
    core.tasks.setState("item1", "done", "parked");
    expect(core.handoffs.ofTask("item1")?.state).toBe("taken");
    await core.channelBind.incoming({ kind: "reaction", chat: RELEASE, ts: "1796746412.010800", on: ROOT, from: { id: "U0BQ1HNQXHQ", name: "Siwei" }, reaction: "ok" });
    await sleep();
    expect(told.filter((x) => x.taskId === "item1").map((x) => x.text.includes('"reaction": "ok"'))).toEqual([true]);
    expect(core.tasks.list().filter((c) => c.taskId.startsWith("item"))).toHaveLength(1);
    const last = core.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 50 }).map((e) => e.body as Bodies["bridge_msg"]).filter((b) => b.binding).at(-1)!;
    expect(last).toMatchObject({ state: "task", taskId: "item1" });
  });
});
