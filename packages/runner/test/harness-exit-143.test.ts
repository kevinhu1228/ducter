import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import type { HarnessEvent, HarnessSession } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../../core/src/clock.ts";
import { openLog } from "../../core/src/log.ts";
import { createMcpHub } from "../../core/src/mcp.ts";
import { createRegistry } from "../../core/src/registry.ts";
import { createWork } from "../../core/src/work.ts";
import { tempDir, tick } from "../../core/test/helpers.ts";
import { Normalizer } from "../src/normalize.ts";
import { DeviceOfflineError } from "../src/remote.ts";
import { createRunner } from "../src/runner.ts";
import { createFakeCore, waitFor } from "./fake-core.ts";

function session() {
  const normalizer = new Normalizer(() => undefined);
  let stream!: ReadableStreamDefaultController<HarnessEvent>;
  const events = new ReadableStream<HarnessEvent>({ start(controller) { stream = controller; } });
  const sent: string[] = [];
  let busy = false;
  let ended = false;
  function exit(code?: number) {
    if (ended) return;
    ended = true;
    for (const event of normalizer.push({ kind: "exited", code })) stream.enqueue(event);
    stream.close();
  }
  const agent: HarnessSession = {
    id: "native-882",
    canSteer: false,
    busy: () => busy,
    events: () => events,
    async send(text) {
      busy = true;
      sent.push(text);
    },
    async interrupt() {},
    async close() { exit(143); },
  };
  function output() {
    stream.enqueue({ role: "assistant", text: "Working..." });
  }
  function endTurn(outcome = "completed") {
    busy = false;
    stream.enqueue({ role: "system", turnEnd: true, raw: { kind: "turn_ended", outcome } });
  }
  return {
    agent,
    sent,
    output,
    exit,
    endTurn,
    disconnect: () => {
      if (ended) return;
      ended = true;
      stream.error(new DeviceOfflineError("home"));
    },
  };
}

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  const fn = cleanup;
  cleanup = undefined;
  await fn?.();
});

function setup(parkIdleMs = 0) {
  const temp = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-24T00:00:00Z"));
  const log = openLog({ path: join(temp.dir, "ducter.db"), persona: "p1", clock });
  const tasks = createRegistry(log, clock);
  const sessions: ReturnType<typeof session>[] = [];
  const runner = createRunner({ ...createFakeCore(temp.dir), log, tasks }, {
    parkIdleMs,
    harness: {
      available: async () => [],
      async start() {
        const next = session();
        sessions.push(next);
        return next.agent;
      },
    },
  });
  cleanup = async () => {
    await runner.dispose();
    log.close();
    temp.cleanup();
  };
  async function open() {
    const { taskId } = await runner.openTask({ persona: "p1", title: "Review", brief: "Review changes.", place: { kind: "none" } });
    await runner.whenStarted(taskId);
    return taskId;
  }
  async function liveTurn(taskId: string) {
    const first = sessions[0]!;
    first.output();
    await tick();
    expect(tasks.get(taskId)).toMatchObject({ attention: "working", residency: "hot" });
    return first;
  }
  const states = (taskId: string) => log.read({ stream: `task:${taskId}`, kinds: ["task_state"] }).map(event => event.body as Bodies["task_state"]);
  return { clock, log, tasks, runner, sessions, open, liveTurn, states };
}

for (const [attention, code] of [["working", 143], ["queued", 137]] as const) {
  test(`a ${attention} task whose harness exits with code ${code} is resumed once; dying again, it fails without parking as active`, async () => {
    const { open, liveTurn, tasks, states, sessions } = setup();
    const taskId = await open();
    const first = await liveTurn(taskId);
    if (attention === "queued") tasks.setState(taskId, attention, "hot");
    first.exit(code);
    await waitFor(() => sessions[1]?.sent.length, "resumed turn");
    expect(sessions[1]!.sent[0]).toContain("Your process ended in the middle of the work");
    expect(tasks.get(taskId)?.attention).toBe("working");
    sessions[1]!.exit(code);
    await waitFor(() => tasks.get(taskId)?.attention === "failed", "failed");
    expect(states(taskId).filter(state => state.attention === "failed")).toEqual([
      { taskId, attention: "failed", residency: "parked", reason: `harness exited (code ${code})` },
    ]);
  });
}

// D1155: a turn with no end is one cut off, whatever its process says of how it went.
for (const code of [0, undefined]) {
  test(`exit code ${code} in the middle of a turn is resumed once; again, it fails; after its turn's end it only parks`, async () => {
    const { open, liveTurn, sessions, tasks } = setup();
    const taskId = await open();
    (await liveTurn(taskId)).exit(code);
    await waitFor(() => sessions[1]?.sent.length, "resumed turn");
    expect(sessions[1]!.sent[0]).toContain("Your process ended in the middle of the work");
    expect(tasks.get(taskId)?.attention).toBe("working");
    sessions[1]!.exit(code);
    await waitFor(() => tasks.get(taskId)?.attention === "failed", "failed");
    expect(sessions).toHaveLength(2);
  });

  test(`exit code ${code} between turns only parks the task`, async () => {
    const { open, sessions, tasks } = setup();
    const taskId = await open();
    sessions[0]!.endTurn("aborted");
    await tick();
    const was = tasks.get(taskId)!.attention;
    sessions[0]!.exit(code);
    await waitFor(() => tasks.get(taskId)?.residency === "parked", "parked");
    await tick();
    expect(tasks.get(taskId)?.attention).toBe(was);
    expect(sessions).toHaveLength(1);
  });
}

for (const attention of ["needs_you", "done"] as const) {
  test(`exit 143 preserves ${attention}`, async () => {
    const { open, liveTurn, tasks } = setup();
    const taskId = await open();
    const first = await liveTurn(taskId);
    tasks.setState(taskId, attention, "hot");
    first.exit(143);
    await tick();
    expect(tasks.get(taskId)).toMatchObject({ attention, residency: "parked" });
    expect(tasks.get(taskId)?.reason).toBeUndefined();
  });
}

test("losing the local holder mid-turn resumes the task", async () => {
  const { open, liveTurn, sessions, tasks, states } = setup();
  const taskId = await open();
  (await liveTurn(taskId)).disconnect();
  await waitFor(() => sessions[1]?.sent.length, "resumed turn");
  expect(states(taskId).some(state => state.attention === "failed")).toBe(false);
  expect(tasks.get(taskId)).toMatchObject({ attention: "working", residency: "hot" });
});

test("a resumed task that finishes a turn may be resumed again", async () => {
  const { open, liveTurn, sessions, tasks } = setup();
  const taskId = await open();
  (await liveTurn(taskId)).exit(143);
  await waitFor(() => sessions[1]?.sent.length, "first resume");
  sessions[1]!.endTurn();
  await tick();
  await waitFor(() => sessions[1]!.sent.length > 1, "its nudge");
  sessions[1]!.exit(137);
  await waitFor(() => sessions[2]?.sent.length, "second resume");
  expect(tasks.get(taskId)?.attention).toBe("working");
});

test("an intentional idle park ignores exit 143, but a resumed process can fail before its first reply", async () => {
  const { open, runner, sessions, tasks, states } = setup(1);
  const taskId = await open();
  sessions[0]!.endTurn("aborted");
  await waitFor(() => tasks.get(taskId)?.residency === "parked", "idle park");
  expect(states(taskId).some(state => state.attention === "failed")).toBe(false);
  await runner.send(taskId, "Continue");
  sessions[1]!.exit(143);
  await waitFor(() => sessions[2]?.sent.length, "resumed turn");
  sessions[2]!.exit(143);
  await waitFor(() => tasks.get(taskId)?.attention === "failed", "failed");
  expect(tasks.get(taskId)).toMatchObject({ attention: "failed", residency: "parked", reason: "harness exited (code 143)" });
});

test("dropping a running task ignores its process's exit 143", async () => {
  const { open, runner, tasks, states } = setup();
  const taskId = await open();
  await runner.drop(taskId);
  await tick();
  expect(tasks.get(taskId)).toMatchObject({ attention: "dropped", residency: "parked" });
  expect(states(taskId).some(state => state.attention === "failed")).toBe(false);
});

test("words waiting for Stop reach the next session once without emitting a failed flicker", async () => {
  const { open, liveTurn, runner, sessions, states } = setup();
  const taskId = await open();
  const first = await liveTurn(taskId);
  await runner.interrupt(taskId);
  expect(await runner.send(taskId, "Check the tests", undefined, "partner", undefined, undefined, { conversation: true })).toEqual({ delivered: "queued" });
  first.exit(143);
  await tick();
  expect(states(taskId).some(state => state.attention === "failed")).toBe(false);
  await waitFor(() => sessions[1]?.sent.length, "follow-up after Stop");
  expect(sessions[1]!.sent).toEqual([expect.stringContaining("Check the tests")]);
});

test("exit 143 releases the routine's running task before the next tick", async () => {
  const { log, tasks, runner, clock, liveTurn, sessions } = setup();
  const work = createWork({ log, tasks, runner: () => runner, clock, persona: "p1", mcp: createMcpHub({ secret: "test" }) });
  try {
    const trigger = { kind: "time", every: "minutes", minutes: 10, time: "00:00", zone: "world", tz: "UTC" } as const;
    const { routineId } = await work.routines.make({ name: "Review", brief: "Review changes.", trigger });
    const running = () => work.routines.get(routineId)?.running;
    clock.advance(10 * 60_000);
    const taskId = await waitFor(running, "first firing");
    await runner.whenStarted(taskId);
    (await liveTurn(taskId)).exit(143);
    await waitFor(() => sessions[1]?.sent.length, "resumed turn");
    sessions[1]!.exit(143);
    await waitFor(() => !running(), "the run let go");
    clock.advance(10 * 60_000);
    const next = await waitFor(running, "next firing");
    await runner.whenStarted(next);
    expect(next).not.toBe(taskId);
    const runs = log.read({ kinds: ["routine_run"] }).map(event => event.body as Bodies["routine_run"]);
    expect(runs.map(run => run.state)).toEqual(["started", "failed", "started"]);
    expect(runs[1]?.reason).toBe("harness exited (code 143)");
  } finally {
    work.stop();
  }
});
