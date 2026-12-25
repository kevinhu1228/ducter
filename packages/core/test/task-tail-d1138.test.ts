// D1138: hel, 2026-12-25. A task at work showed "1 running in the background, 41h 13m": a Codex shell
// from two days before, gone when the task was switched to Claude Code 25 minutes later. And a goal met
// 18 days before still stood on the page.
import { expect, test } from "bun:test";
import { backgroundOf, type LogEvent } from "@ducter/protocol";
import { createBackgroundIndex } from "../src/background.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

const at = (min: number) => new Date(Date.parse("2026-12-23T11:49:00Z") + min * 60_000).toISOString();
const ev = (min: number, raw: object) => ({ ts: at(min), kind: "task_event", body: { taskId: "t", role: "system", raw } });
const session = (min: number, harness: string, sessionId: string) => ev(min, { sessionId, harness });
const shell = (min: number, act: string, more: object = {}) => ev(min, { background: { id: "x1", act, type: "shell", what: "bun run dev", ...more } });

test("another agent took over: what the one before ran no longer runs", () => {
  const b = backgroundOf([session(0, "codex", "s1"), shell(1, "started", { stop: true }), session(25, "claude-code", "s2")], true)!;
  expect(b.jobs[0]).toMatchObject({ state: "unknown", endedAt: at(25) });
  expect(b.jobs[0]!.stop).toBeUndefined();
  expect(b.done).toBe(1);
});

test("the same session said again changes nothing; an end heard after the switch is still its end", () => {
  expect(backgroundOf([session(0, "codex", "s1"), shell(1, "started"), session(9, "codex", "s1")], true)!.jobs[0]!.state).toBe("running");
  expect(backgroundOf([session(0, "codex", "s1"), shell(1, "started"), session(9, "codex", "s2"), shell(10, "ended", { exitCode: 0 })], true)!.jobs[0]).toMatchObject({ state: "done", endedAt: at(10) });
});

test("the index reads the sessions with the acts, live and from the Log; a task with none has no tray", () => {
  const evs = [session(0, "codex", "s1"), shell(1, "started")].map((e, i) => ({ ...e, seq: i + 1, stream: "task:t" })) as unknown as LogEvent[];
  const ix = createBackgroundIndex({ read: (o: { fromSeq?: number }) => (o.fromSeq ? [] : evs) } as never);
  expect(ix.of("t", "hot")!.jobs[0]!.state).toBe("running");
  ix.onEvent({ ...session(25, "claude-code", "s2"), seq: 3, stream: "task:t" } as unknown as LogEvent);
  expect(ix.of("t", "hot")!.jobs[0]!.state).toBe("unknown");
  const none = createBackgroundIndex({ read: () => [evs[0]] } as never);
  expect(none.of("t", "hot")).toBeUndefined();
});

test("a goal that ended goes when the task is given its next words; one still on stays", async () => {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, deviceProbes: { cua: async () => ({ missing: "t" }), harnesses: async () => [], kind: async () => "laptop" as const } });
  const say = async (kind: string, body: object) => (core.log.append({ persona: "default", stream: "task:t", origin: "partner", kind, body: { taskId: "t", ...body } } as never), await Bun.sleep(15));
  const open = (brief: string) => say("task_open", { title: "Letter", project: "", place: { kind: "none" }, harness: "claude-code", brief });
  try {
    await open("one");
    await say("until", { condition: "both pictures agree", maxTries: 20, state: "on" });
    await open("two");
    expect(core.tasks.get("t")!.until?.state).toBe("on");
    await say("until", { condition: "both pictures agree", maxTries: 20, state: "met", stop: "met" });
    expect(core.tasks.get("t")!.until?.state).toBe("met");
    await open("three");
    expect(core.tasks.get("t")!.until).toBeUndefined();
  } finally {
    await core.stop();
    t.cleanup();
  }
});
