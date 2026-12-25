// D1161: 在你的终端里接着做 / Continue in your terminal. A task's own session is lent to the person,
// never shared: the real core and the real runner over a scripted agent, a synthetic session record
// in a scratch home. No real agent, no real terminal.
import { afterEach, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, ClientFrame, ServerFrame } from "@ducter/protocol";
import { LENT, terminalCommand, terminalOffered } from "@ducter/protocol";
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { createRunner } from "../../runner/src/index.ts";
import { startCore } from "../src/core.ts";
import { createInTerminal, sessionLook } from "../src/in-terminal.ts";
import { createLocalAgents } from "../src/local-agents/index.ts";
import { writeSession } from "./fixtures-agents.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const ID = "3b0c2e44-0b5e-4c2e-9a77-2f3d1c0e9a55";

class Session implements HarnessSession {
  canSteer = true;
  sent: string[] = [];
  closed = false;
  working = false;
  private buf: HarnessEvent[] = [];
  private wake?: () => void;
  constructor(readonly id: string) {}
  busy() {
    return this.working;
  }
  async send(text: string) {
    this.sent.push(text);
    this.working = true;
  }
  async interrupt() {
    this.working = false;
    this.push({ role: "system", text: "turn aborted", turnEnd: true, raw: { kind: "turn_ended", outcome: "aborted" } });
  }
  say(e: HarnessEvent) {
    this.push(e);
  }
  async close() {
    this.closed = true;
    this.wake?.();
  }
  private push(e: HarnessEvent) {
    this.buf.push(e);
    this.wake?.();
  }
  events(): AsyncIterable<HarnessEvent> {
    const self = this;
    return {
      async *[Symbol.asyncIterator]() {
        for (;;) {
          while (!self.buf.length && !self.closed) await new Promise<void>((r) => (self.wake = r));
          const v = self.buf.shift();
          if (!v) return;
          yield v;
        }
      },
    };
  }
}
class Port implements HarnessPort {
  sessions: Session[] = [];
  specs: SessionSpec[] = [];
  async start(spec: SessionSpec) {
    this.specs.push(spec);
    const s = new Session(ID);
    this.sessions.push(s);
    return s;
  }
  async available() {
    return [];
  }
}

const until = async (what: string, ok: () => unknown, ms = 4000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`never: ${what}`);
    await Bun.sleep(5);
  }
};

async function boot(o: { park?: number } = {}) {
  const t = tempDir();
  stops.push(t.cleanup);
  const dir = realpathSync(t.dir);
  const home = join(dir, "home");
  const folder = join(home, "it's mine");
  mkdirSync(folder, { recursive: true });
  const live = new Set<number>();
  const reader = createLocalAgents({ home, env: {}, alive: (p) => live.has(p) });
  const core = startCore({ dataDir: join(dir, "data"), port: 0, batchMs: 5, localAgents: reader, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [], kind: async () => "laptop" as const } });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const port = new Port();
  const bare = await createRunner(core, { harness: port, parkIdleMs: o.park ?? 40 } as never);
  const runner = bare;
  core.setRunner(runner);
  const file = writeSession(home, { agent: "claude-code", id: ID, cwd: folder, turns: [["Fix the total", "Done."]], startedAt: new Date(Date.now() - 60_000), updatedAt: new Date(Date.now() - 1000) });
  const card = await runner.openTask({ persona: core.persona.id, title: "Total", brief: "Fix the total", place: { kind: "folder", path: folder, device: "local" } as never, harness: "claude-code" });
  const id = card.taskId;
  await until("its first turn", () => port.sessions[0]?.sent.length);
  const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
  stops.push(() => ws.close());
  await new Promise((r) => (ws.onopen = r));
  const got: ServerFrame[] = [];
  ws.onmessage = (m) => typeof m.data === "string" && got.push(JSON.parse(m.data));
  const say = (f: ClientFrame | { t: "hello"; client: string }) => ws.send(JSON.stringify(f));
  say({ t: "hello", client: "web" });
  const ask = async (op: "take" | "back", sure?: boolean) => {
    const n = got.length;
    say({ t: "task_terminal", taskId: id, op, ...(sure ? { sure } : {}) });
    await until(`${op}'s answer`, () => got.slice(n).some((f) => f.t === "task_terminal"));
    return got.slice(n).find((f) => f.t === "task_terminal") as Extract<ServerFrame, { t: "task_terminal" }>;
  };
  const there = () => core.tasks.onHand().tasks.find((c) => c.taskId === id)?.terminal;
  /** What the person does in their terminal: it opens there, they say something, it answers. */
  const inTheirs = (pid: number) => {
    live.add(pid);
    mkdirSync(join(home, ".claude", "sessions"), { recursive: true });
    writeFileSync(join(home, ".claude", "sessions", `${pid}.json`), JSON.stringify({ pid, sessionId: ID, cwd: folder }));
    const base = { cwd: folder, sessionId: ID, isSidechain: false };
    const at = (n: number) => new Date(Date.now() + n).toISOString();
    appendFileSync(file, `${JSON.stringify({ ...base, type: "user", message: { role: "user", content: "round half up" }, uuid: "t1", timestamp: at(5) })}\n${JSON.stringify({ ...base, type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "It rounds half up now." }] }, uuid: "t2", timestamp: at(6) })}\n`);
  };
  const lines = () => core.log.read({ stream: `task:${id}`, kinds: ["task_event"], limit: 500 }).map((e) => e.body as Bodies["task_event"]);
  return { core, port, runner, id, ask, there, inTheirs, live, lines, folder, say, got, dir };
}

test("lent once Ducter's own side closed; nothing reaches it meanwhile; taken back, what was said there is on the record and what waited is said", async () => {
  const b = await boot();
  // It is at work: it stops, its session closes once quiet, and only then is it theirs.
  expect(await b.ask("take")).toMatchObject({ ok: true });
  await until("it is theirs", () => b.there()?.state === "yours");
  expect(b.port.sessions[0]!.closed).toBe(true);
  expect(b.there()!.command).toBe(`cd '${b.folder.replace("'", "'\\''")}' && claude --resume ${ID}`);
  expect(b.core.tidyHold!(b.id)).toBeTruthy(); // its working copy stays

  // The partner, a timer, another window: it waits, sent twice on a poor link or not.
  for (const _ of [1, 2]) b.say({ t: "task_send", taskId: b.id, text: "the tests are red", clientId: "c1" });
  await until("it waits", () => b.there()?.held);
  expect(await b.runner.switchBody!(b.id, "codex")).toMatchObject({ ok: false });
  await expect(b.runner.reopen!(b.id)).rejects.toThrow("terminal");
  await Bun.sleep(60);
  expect(b.port.sessions.length).toBe(1);
  expect(b.there()!.held).toBe(1);

  // Still open there: it waits for them, then picks up by itself.
  b.inTheirs(901);
  expect(await b.ask("back")).toMatchObject({ ok: true });
  expect(b.there()?.state).toBe("returning");
  await b.core.inTerminal!.lookNow();
  expect(b.there()?.state).toBe("returning");
  b.live.clear();
  await b.core.inTerminal!.lookNow();
  expect(b.there()).toBeUndefined();
  const said = b.lines().filter((x) => (x.raw as { terminal?: unknown })?.terminal);
  expect(said.map((x) => [x.role, x.from ?? "", x.text])).toEqual([
    ["system", "ducter", "the user went on in their own terminal (Claude Code); what was said there follows"],
    ["user", "user", "round half up"],
    ["assistant", "", "It rounds half up now."],
  ]);
  // The words that waited open the same session again.
  await until("the same session goes on", () => b.port.sessions[1]?.sent.length);
  expect(b.port.specs[1]!.resumeSessionId).toBe(ID);
  expect(b.port.sessions[1]!.sent[0]).toContain("the tests are red");
});

test("a quiet one is theirs at once; while Ducter waits on its side it says what for, and taking it back then goes on as it was", async () => {
  const b = await boot({ park: 60_000 });
  const bg = (act: string) => b.port.sessions[0]!.say({ role: "system", text: act, raw: { kind: "background", background: { id: "b1", act, what: "bun dev" } } });
  bg("started");
  await b.ask("take");
  await until("it waits for its job", () => b.there()?.waits === "background");
  expect(b.there()).toMatchObject({ state: "closing", waits: "background" });
  expect(b.there()?.command).toBeUndefined(); // no line to run yet
  await b.runner.send(b.id, "go on", undefined, "ducter");
  expect(b.port.sessions[0]!.sent).toHaveLength(1);
  await until("counted", () => b.there()?.held === 1);
  await b.ask("back");
  expect(b.there()).toBeUndefined();
  await until("said to the open session", () => b.port.sessions[0]!.sent.some((x) => x.includes("go on")));
  expect(b.port.sessions.length).toBe(1);
  await b.runner.interrupt(b.id);
  bg("ended");
  await b.ask("take");
  await b.core.inTerminal!.lookNow();
  expect(b.there()?.state).toBe("yours"); // no idle minutes to wait
  expect(b.port.sessions[0]!.closed).toBe(true);
});

test("not theirs while a process there still says it has the session open: one a killed home left behind", async () => {
  const b = await boot({ park: 60_000 });
  mkdirSync(join(b.dir, "home", ".claude", "sessions"), { recursive: true });
  writeFileSync(join(b.dir, "home", ".claude", "sessions", "77.json"), JSON.stringify({ pid: 77, sessionId: ID, cwd: b.folder }));
  b.live.add(77);
  await b.ask("take");
  await until("asked", () => b.there()?.waits === "open");
  await b.core.inTerminal!.lookNow();
  expect(b.there()).toMatchObject({ state: "closing", waits: "open" });
  b.live.clear();
  await b.core.inTerminal!.lookNow();
  expect(b.there()?.state).toBe("yours");
});

test("the home refuses to merge or publish it, and to give its session to anything else, while they have it", async () => {
  const b = await boot();
  await b.ask("take");
  await until("theirs", () => b.there()?.state === "yours");
  for (const x of [b.runner.merge(b.id), b.runner.openPr!(b.id), b.runner.switchBody!(b.id, "codex"), b.runner.switchAccount!(b.id, 2)]) expect(await x).toMatchObject({ ok: false, message: LENT });
  expect(b.core.lent!(b.id)).toBe(true);
  // Not done, and nothing the person is asked about: it waits, on its row and in the counts.
  expect(b.core.tasks.onHand().tasks.find((c) => c.taskId === b.id)?.truth).toMatchObject({ state: "waiting" });
  expect(b.core.tasks.onHand().counts).toMatchObject({ needs_you: 0, waiting: 1 });
});

test("a restart keeps who has it; cancelling the task shows nothing of it and keeps it theirs; what can't be opened says why", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const cards: Record<string, never> = {};
  const card = (id: string, x = {}) => (cards[id] = { taskId: id, persona: "p", harness: "codex", attention: "done", residency: "parked", place: { kind: "none", device: "d2" }, ...x } as never);
  const events: unknown[] = [{ kind: "task_event", body: { taskId: "a", role: "system", raw: { sessionId: "0199aaaa-bbbb", harness: "codex", cwd: "/w/a", device: "d2" } } }];
  const said: unknown[] = [];
  const goes: string[] = [];
  let look: Record<string, unknown> | Error = { now: 1000, turns: [] };
  const mk = () => createInTerminal({ dataDir: t.dir, now: () => 5000, log: { read: (o: { kinds: string[] }) => events.filter((e) => o.kinds.includes((e as { kind: string }).kind)), append: (e: unknown) => said.push(e) } as never, card: (id) => cards[id], runner: () => ({ letGo: async () => ({ ok: true }), goOn: (id: string) => goes.push(id), waiting: () => 1 }) as never, look: async () => { if (look instanceof Error) throw look; return look as never; } });
  let m = mk();
  card("a", { harness: "pi" });
  expect(await m.take("a")).toMatchObject({ ok: false, why: "agent" });
  card("a", { residency: "archived" });
  expect(await m.take("a")).toMatchObject({ ok: false, why: "gone" });
  card("a");
  look = new Error("offline");
  expect(await m.take("a")).toMatchObject({ ok: false, why: "away" });
  look = new Error("unknown op session_look");
  expect(await m.take("a")).toMatchObject({ ok: false, why: "old" });
  expect(m.of("a")).toBeUndefined();
  // An older Codex, whose records don't say whether it is open there.
  look = { now: 1000, turns: [], env: { CODEX_HOME: "/d/accounts/codex/2" } };
  await m.take("a");
  m = mk();
  expect(m.of("a")).toEqual({ state: "yours", at: new Date(5000).toISOString(), command: "cd /w/a && CODEX_HOME=/d/accounts/codex/2 codex resume 0199aaaa-bbbb", unsure: true, held: 1 });
  // Codex says only that its record was just written: it waits, unless the person says it is closed.
  look = { now: 60_000, turns: [], open: "recent", written: 50_000 };
  await m.back("a");
  expect(m.of("a")?.state).toBe("returning");
  await m.back("a", true);
  expect(m.of("a")).toBeUndefined();
  expect(goes).toEqual(["a"]);
  expect(said).toEqual([]);
  // Ducter's own last words to it, before it was theirs, are not someone at it.
  look = { now: 1000, turns: [] };
  await m.take("a");
  look = { now: 1500, turns: [], open: "recent", written: 900 };
  await m.back("a");
  expect(m.of("a")).toBeUndefined();
  // One whose records do: exact, however lately it wrote.
  look = { now: 1000, turns: [], tells: true };
  await m.take("a");
  expect(m.of("a")?.unsure).toBeUndefined();
  look = { now: 60_000, turns: [], tells: true, open: "running", written: 1200 };
  await m.back("a", true);
  expect(m.of("a")?.state).toBe("returning");
  look = { now: 60_000, turns: [], tells: true, open: "recent", written: 59_000 };
  await m.back("a");
  expect(m.of("a")).toBeUndefined();
  look = { now: 1000, turns: [] };
  await m.take("a");
  card("a", { attention: "dropped" });
  expect(m.of("a")).toBeUndefined();
  expect(m.lent("a")).toBe(true); // undone, it is still in their terminal: never opened beside it
  card("a");
  expect(m.of("a")?.state).toBe("yours");
});

test("the look reads one session, on its own account's records", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const acc = join(t.dir, "accounts", "claude-code", "2");
  mkdirSync(join(acc, "projects", "-w"), { recursive: true });
  const line = (at: string, role: string, text: string) => JSON.stringify({ cwd: "/w", sessionId: ID, type: role, isSidechain: false, message: { role, content: role === "user" ? text : [{ type: "text", text }] }, uuid: at, timestamp: at });
  writeFileSync(join(acc, "projects", "-w", `${ID}.jsonl`), [line("2026-12-26T01:00:00.000Z", "user", "old"), line("2026-12-26T02:00:00.000Z", "user", "new")].join("\n") + "\n");
  const l = sessionLook(t.dir, { agent: "claude-code", id: ID, account: 2, since: Date.parse("2026-12-26T01:30:00Z") }, { home: join(t.dir, "nobody") });
  expect(l).toMatchObject({ cwd: "/w", env: { CLAUDE_CONFIG_DIR: acc }, turns: [{ role: "user", text: "new" }] });
  expect(sessionLook(t.dir, { agent: "claude-code", id: ID }, { home: join(t.dir, "nobody") }).cwd).toBeUndefined();
});

// Codex locks the session it writes (flock on thread-writer-locks/<id>.lock). A real second process holds it here.
test.skipIf(process.platform === "win32")("Codex's own lock says whether its session is open: held, let go, or a file left by one that was killed", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const home = join(t.dir, ".codex");
  const id = "01a1e522-a9c6-7d53-9d33-0dfcdf329f76";
  mkdirSync(join(home, "sessions"), { recursive: true });
  const agents = createLocalAgents({ home: t.dir, env: {} });
  expect(agents.tellsOpen("codex", id)).toBe(false); // an older one keeps no locks
  mkdirSync(join(home, "thread-writer-locks"));
  expect(agents.tellsOpen("codex", id)).toBe(true);
  expect(agents.openNow("codex", id)).toBeUndefined();
  const file = join(home, "thread-writer-locks", `${id}.lock`);
  writeFileSync(file, "");
  const p = Bun.spawn([process.execPath, "-e", `
    const { dlopen } = require("bun:ffi");
    const names = process.platform === "darwin" ? ["libSystem.B.dylib"] : ["libc.so.6", "libc.musl-x86_64.so.1", "libc.musl-aarch64.so.1"];
    let lib; for (const n of names) try { lib = dlopen(n, { flock: { args: ["i32", "i32"], returns: "i32" } }); break; } catch {}
    const r = lib.symbols.flock(require("node:fs").openSync(process.argv.at(-1), "r"), 2);
    console.log("held", r); setInterval(() => {}, 1000);`, file], { stdout: "pipe" });
  stops.push(() => p.kill("SIGKILL"));
  expect(new TextDecoder().decode((await p.stdout.getReader().read()).value)).toContain("held 0");
  expect(agents.openNow("codex", id)).toBe("running");
  expect(sessionLook(t.dir, { agent: "codex", id }, { home: t.dir })).toMatchObject({ open: "running", tells: true });
  p.kill("SIGKILL");
  await p.exited;
  expect(agents.openNow("codex", id)).toBeUndefined();
});

test("the line itself, and who is offered it", () => {
  expect(terminalCommand({ harness: "codex", sessionId: "0199-aa", cwd: "C:\\it's", env: { CODEX_HOME: "D:\\x" }, windows: true })).toBe("cd 'C:\\it''s'; $env:CODEX_HOME = 'D:\\x'; codex resume 0199-aa");
  expect(terminalCommand({ harness: "codex", sessionId: "x; rm -rf ~", cwd: "/w" })).toBeUndefined();
  expect(terminalCommand({ harness: "pi", sessionId: "0199-aa", cwd: "/w" })).toBeUndefined();
  const c = { harness: "claude-code", residency: "parked", attention: "done" };
  expect(terminalOffered(c)).toBe(true);
  for (const x of [{ harness: "pi" }, { residency: "archived" }, { attention: "queued" }, { attention: "dropped" }, { imported: {} }]) expect(terminalOffered({ ...c, ...x })).toBe(false);
});
