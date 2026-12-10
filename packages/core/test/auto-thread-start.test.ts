// D-PENDING-AUTOTHREAD: a word in an Auto's thread is never lost when the run's computer can't start
// its session, and words that arrive while a start is under way join it (one start, never several).
//
// hel, 2026-12-10, mem-release (task dvi3a8f4, Codex on the worker Mac "Macbook Pro M3"):
//   07:54:29 .. 07:59:27 four waits fired and the approver's 「在 GA 流程了么？」 came in (07:58:28) while
//            the Mac didn't answer: each started its own session;
//   08:00:37, 08:01:27 two starts failed ("didn't answer start in 300 s"); 08:01:40 and 08:03:25 two
//            sessions came up side by side; 08:03:28 the question's own start failed last, its words
//            were not held (only a card's answer was, #363), and the Slack envelope got the throw.
// The real core and runner over an agent whose start hangs and then fails, as the Mac's did.
import { afterEach, expect, test } from "bun:test";
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import type { LogEvent } from "@ducter/protocol";
import { createRunner } from "../../runner/src/index.ts";
import { startCore } from "../src/core.ts";
import { undelivered } from "../src/decisions.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

class Quiet implements HarnessSession {
  canSteer = true;
  sent: string[] = [];
  private done = false;
  private wake?: () => void;
  constructor(readonly id: string) {}
  busy() {
    return false;
  }
  async send(text: string) {
    this.sent.push(text);
  }
  async interrupt() {}
  async close() {
    this.done = true;
    this.wake?.();
  }
  events(): AsyncIterable<HarnessEvent> {
    const self = this;
    return {
      async *[Symbol.asyncIterator]() {
        while (!self.done) await new Promise<void>((r) => (self.wake = r));
      },
    };
  }
}

/** Codex on a Mac that holds the start and then doesn't answer (as the worker's op timed out), or starts at once. */
class Port implements HarnessPort {
  n = 0;
  specs: SessionSpec[] = [];
  sessions: Quiet[] = [];
  /** While set, a start waits for it: true = it starts, false = it fails as the Mac's did. */
  gate?: { promise: Promise<boolean>; open: (ok: boolean) => void };
  hold() {
    let open!: (ok: boolean) => void;
    this.gate = { promise: new Promise<boolean>((r) => (open = r)), open };
  }
  async start(spec: SessionSpec) {
    this.specs.push(spec);
    if (this.gate && !(await this.gate.promise)) throw new Error("Macbook Pro M3 didn't answer start in 300 s");
    const s = new Quiet(`codex-session-${++this.n}`);
    this.sessions.push(s);
    return s;
  }
  async available() {
    return [{ harness: "codex", installed: true, loggedIn: true }];
  }
}

function boot(dir: string, port: Port) {
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, platform: "darwin", push: false, defaultDelayMs: 40, deviceProbes: { cua: async () => ({ missing: "test" }), native: async () => undefined, harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  let n = 0;
  const runner = createRunner(core, { harness: port, newId: () => `gat${String(++n).padStart(5, "0")}`, parkIdleMs: 0 });
  core.setRunner(runner);
  return { core, runner, stop: async () => (await runner.dispose(), await core.stop()) };
}

const until = async (fn: () => unknown, label: string, ms = 10_000) => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error(`timeout: ${label}`);
    await Bun.sleep(5);
  }
};
const steps = (core: ReturnType<typeof startCore>, taskId: string) => core.log.read({ stream: `task:${taskId}`, kinds: ["task_event"], limit: 10_000 }) as LogEvent<"task_event">[];

const WAKE = (n: number) => `等到了：「等候 Mem 专站的 0.10.135 发布说明上线」（found: true）。接着做。(${n})`;
const ASKED = "Siwei（wey-gu 本人） 在 #release：在 GA 流程了么？";

/** The run as it stood at 07:51: it ran, then its session went away (parked, its session id kept). */
async function parkedRun(b: ReturnType<typeof boot>, port: Port) {
  const card = await b.runner.openTask({ persona: "default", title: "mem-release 0.10.135", brief: "Cut the release.", harness: "codex", language: "zh" });
  await b.runner.whenStarted(card.taskId);
  b.core.log.append({ stream: `task:${card.taskId}`, origin: "task", kind: "checkpoint", body: { taskId: card.taskId, text: "GA approved; the site is deploying." } });
  await port.sessions[0]!.close();
  await until(() => b.core.tasks.get(card.taskId)?.residency === "parked", "parked");
  return card.taskId;
}

test("hel 07:54–08:03: waits and the thread's question while the Mac holds the start make one start; when it fails the question is held and goes first in the next session", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const port = new Port();
  const b = boot(t.dir, port);
  stops.push(() => b.stop());
  const id = await parkedRun(b, port);
  const startsBefore = port.specs.length;

  // The Mac holds every start. A wait fires, the approver asks in the thread, another wait fires.
  port.hold();
  const wake1 = b.runner.send(id, WAKE(1), undefined, "partner");
  await until(() => port.specs.length === startsBefore + 1, "the first start");
  const asked = b.runner.send(id, ASKED, undefined, "partner", undefined, undefined, { keep: true });
  const wake2 = b.runner.send(id, WAKE(2), undefined, "partner");
  // (their throws are read below; handled now so none is reported as unhandled meanwhile)
  wake1.catch(() => {});
  wake2.catch(() => {});
  await until(() => steps(b.core, id).filter((e) => e.body.role === "user").length >= 3, "all three logged");
  await Bun.sleep(30);
  // One start in flight, not three: the others joined it.
  expect(port.specs.length).toBe(startsBefore + 1);
  // The question shows in the steps at once, marked as held words.
  const askedIn = steps(b.core, id).find((e) => e.body.role === "user" && e.body.text === ASKED)!;
  expect((askedIn.body.raw as { kept?: boolean }).kept).toBe(true);

  // The Mac doesn't answer: the resume and the fresh start it falls back to fail.
  port.gate!.open(false);
  // A wait's round hears the throw, as before (its keeper arms it again).
  await expect(wake1).rejects.toThrow();
  // The thread's word is never thrown at the chat app: it is held.
  expect(await asked).toEqual({ delivered: "queued" });
  await expect(wake2).rejects.toThrow();
  expect(b.core.tasks.get(id)).toMatchObject({ attention: "failed", cant: { resume: true } });
  // Two starts for the one attempt (its session, then a fresh one), never one per word.
  expect(port.specs.length).toBe(startsBefore + 2);
  expect(port.sessions).toHaveLength(1);
  expect(undelivered(steps(b.core, id), askedIn.seq)).toBe(false); // held, not marked failed: it is owed

  // 08:01:40 the Mac answers; the next wait's round starts a session: the question goes first in that turn.
  port.gate = undefined;
  await b.runner.send(id, WAKE(3), undefined, "partner");
  expect(port.sessions).toHaveLength(2);
  const first = port.sessions[1]!.sent[0]!;
  expect(first).toContain(ASKED);
  expect(first).toContain(WAKE(3));
  expect(first.indexOf(ASKED)).toBeLessThan(first.indexOf(WAKE(3)));
  const carried = steps(b.core, id).find((e) => (e.body.raw as { carried?: number[] } | undefined)?.carried?.includes(askedIn.seq));
  expect(carried).toBeTruthy();
});

test("a start that comes up carries every word that joined it, in the one session", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const port = new Port();
  const b = boot(t.dir, port);
  stops.push(() => b.stop());
  const id = await parkedRun(b, port);
  const startsBefore = port.specs.length;

  port.hold();
  const wake1 = b.runner.send(id, WAKE(1), undefined, "partner");
  await until(() => port.specs.length === startsBefore + 1, "the first start");
  const asked = b.runner.send(id, ASKED, undefined, "partner", undefined, undefined, { keep: true });
  await until(() => steps(b.core, id).some((e) => e.body.text === ASKED), "asked logged");
  port.gate!.open(true);
  await wake1;
  await asked;
  expect(port.specs.length).toBe(startsBefore + 1);
  expect(port.sessions).toHaveLength(2);
  const said = port.sessions[1]!.sent.join("\n---\n");
  expect(said).toContain(WAKE(1));
  expect(said).toContain(ASKED);
  // Logged once each.
  expect(steps(b.core, id).filter((e) => e.body.text === ASKED)).toHaveLength(1);
});
