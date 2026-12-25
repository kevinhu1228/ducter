// D1155 (design/focus-window-states.md, "Words sent to a task"): words sent to a task arrive, once and
// in order, or their sender is told once. Each way they used to be lost, then all of them at random.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, LogEvent } from "@ducter/protocol";
import { openLinkStore } from "@ducter/protocol/src/link-store.ts";
import { heardError, SessionGoneError, type HarnessEvent, type HarnessPort, type HarnessSession, type SessionLinks, type SessionSpec, type WorkerLink, type WorkerSessionFrame } from "@ducter/protocol/src/internal.ts";
import { createRunner, createWorkerHost, registerTaskTools } from "../src/index.ts";
import { MAYBE_HAD, owedFrom } from "../src/owed.ts";
import { DeviceOfflineError } from "../src/remote.ts";
import { createSessionLink } from "../src/session-link.ts";
import { createFakeCore, waitFor, type FakeCore } from "./fake-core.ts";

let dir: string;
let core: FakeCore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-words-"));
  core = fake(dir);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** The fake core with the real Log's session_links and `has`. */
function fake(at: string): FakeCore {
  const c = createFakeCore(at);
  registerTaskTools(c);
  const read = c.log.read.bind(c.log);
  c.log.read = (o) => {
    const has = (o as { has?: string[] }).has;
    const from = (o as { fromSeq?: number }).fromSeq ?? 0;
    const all = read({ ...o, limit: 1e9 }).filter((e) => e.seq >= from && (!has || has.some((k) => JSON.stringify(e.body).includes(JSON.stringify(k)))));
    return (o as { fromSeq?: number }).fromSeq === undefined && o.limit ? all.slice(-o.limit) : all;
  };
  const rows = new Map<string, any>();
  (c.log as { sessionLinks?: SessionLinks }).sessionLinks = {
    get: (id: string) => rows.get(id),
    put: (r: any) => void rows.set(r.taskId, { ...r }),
    advance: (id: string, key: string, n: number, state: () => unknown, fn?: () => void) => {
      fn?.();
      const r = rows.get(id);
      if (r?.key === key) (r.n = n), (r.state = state());
    },
    drop: (id: string, key: string) => void (rows.get(id)?.key === key && rows.delete(id)),
    list: () => [...rows.values()],
  } as unknown as SessionLinks;
  return c;
}

/**
 * An agent with a memory of its own per session id: `read` is every input its model saw, in order.
 * A turn's words are read as it starts; words into a turn are read at its next step (or its end).
 */
class Agent implements HarnessPort {
  read: string[] = [];
  live: Sess[] = [];
  specs: SessionSpec[] = [];
  n = 0;
  steer = true;
  /** The next send takes the words and never answers. */
  hang = false;
  missing = false;
  /** How long each of its events takes to be heard. */
  lag = 0;
  async start(spec: SessionSpec): Promise<HarnessSession> {
    if (this.missing) throw new Error("harness pi is not installed");
    this.specs.push(spec);
    const s = new Sess(this, spec.resumeSessionId ?? `native-${++this.n}`);
    this.live.push(s);
    return s;
  }
  async available() {
    return [];
  }
  get last() {
    return this.live.at(-1)!;
  }
}
class Sess implements HarnessSession {
  turn = false;
  waiting: { text: string; id?: string }[] = [];
  state: "live" | "ended" | "mute" = "live";
  private buf: HarnessEvent[] = [];
  private reading = 0;
  private wake?: () => void;
  constructor(
    private a: Agent,
    readonly id: string,
  ) {}
  get canSteer() {
    return this.a.steer;
  }
  busy = () => this.turn;
  async send(text: string, mode: "turn" | "steer" | "queue" = "turn", _i?: unknown, _f?: unknown, inputId?: string) {
    if (this.state !== "live") throw new SessionGoneError("prompt rejected: runtime exited");
    if (mode === "turn" || !this.turn) {
      if (this.turn) throw new Error("prompt rejected: busy");
      this.turn = true;
      this.a.read.push(text);
      this.emit({ role: "assistant", text: "On it." });
    } else this.waiting.push({ text, ...(inputId ? { id: inputId } : {}) });
    if (this.a.hang) {
      this.a.hang = false;
      await new Promise(() => {});
    }
    return { behind: this.buf.length + this.reading };
  }
  /** Its model's next step: it reads what came meanwhile. */
  step() {
    for (const w of this.waiting.splice(0)) {
      this.a.read.push(w.text);
      this.emit({ role: "system", raw: { kind: "user_echo", input: w.text, ...(w.id ? { inputId: w.id } : {}) } });
    }
  }
  end(outcome = "completed") {
    if (this.state !== "live" || !this.turn) return;
    this.step();
    this.turn = false;
    this.emit({ role: "system", text: `turn ${outcome}`, turnEnd: true, raw: { kind: "turn_ended", outcome } });
  }
  /** Its process ends and says so. */
  exit() {
    if (this.state === "live") this.emit({ role: "system", text: "harness exited (code 1)", raw: { kind: "exited" } });
    this.state = "ended";
    this.turn = false;
    this.wake?.();
  }
  /** Its process is gone and its stream never says so (the 177 refusals in a row). */
  vanish() {
    if (this.state === "live") this.state = "mute";
  }
  async interrupt() {
    this.end("aborted");
  }
  async close() {
    this.state = "ended";
    this.wake?.();
  }
  emit(e: HarnessEvent) {
    this.buf.push(e);
    this.wake?.();
  }
  async *events() {
    for (;;) {
      while (this.buf.length) {
        this.reading = 1;
        if (this.a.lag) await Bun.sleep(this.a.lag);
        yield this.buf.shift()!;
        this.reading = 0;
      }
      if (this.state === "ended") return;
      await new Promise<void>((r) => (this.wake = r));
    }
  }
}

const ID = "tsk01155";
const steps = () => core.events.filter((e) => e.kind === "task_event") as LogEvent<"task_event">[];
const failures = () => steps().filter((e) => /^delivery failed/.test(e.body.text ?? ""));
const heard = (a: Agent, w: string) => a.read.filter((x) => x.includes(w));
async function open(agent: Agent, o: object = {}) {
  const runner = createRunner(core, { harness: agent, newId: () => ID, parkIdleMs: 0, ...o });
  await runner.openTask({ persona: "p1", title: "t", brief: "b", place: { kind: "none" } });
  await runner.whenStarted(ID);
  return runner;
}
/** Its turn ends, and the one asking for its report. */
async function rest(a: Agent) {
  for (let i = 0; i < 3; i++) a.last.end(), await Bun.sleep(8);
}
/** Another home on the same Log, the first one gone. */
async function restart(old: ReturnType<typeof createRunner>, agent: Agent, o: object = {}) {
  await old.dispose();
  return createRunner(core, { harness: agent, newId: () => "never", parkIdleMs: 0, ...o });
}

describe("a session that is gone is noticed", () => {
  test("the words that meet it open it again by its id, once; the next ones go straight there", async () => {
    const a = new Agent();
    const r = await open(a);
    await rest(a);
    a.last.vanish();
    expect(await r.send(ID, "W1", undefined, "partner")).toEqual({ delivered: "prompted" });
    expect(a.specs.map((s) => s.resumeSessionId)).toEqual([undefined, "native-1"]);
    a.last.end();
    await r.send(ID, "W2", undefined, "user");
    expect(a.specs).toHaveLength(2);
    expect([heard(a, "W1").length, heard(a, "W2").length, failures().length]).toEqual([1, 1, 0]);
    await r.dispose();
  });

  test("words into a turn that is gone: said in the session opened again, which hears it was cut off", async () => {
    const a = new Agent();
    const r = await open(a);
    a.last.vanish(); // mid-turn
    await r.send(ID, "W1", undefined, "user");
    expect(a.specs[1]!.resumeSessionId).toBe("native-1");
    expect(a.last.turn).toBe(true);
    expect(heard(a, "W1")).toHaveLength(1);
    expect(heard(a, "W1")[0]).toContain("Your process ended in the middle of the work");
    await r.dispose();
  });

  test("an id the agent no longer knows: a new session from the brief and saved progress, with the words", async () => {
    const a = new Agent();
    const r = await open(a);
    await rest(a);
    a.last.vanish();
    const start = a.start.bind(a);
    a.start = async (spec) => {
      if (spec.resumeSessionId === "native-1") throw new Error("No conversation found with session ID");
      return start(spec);
    };
    await r.send(ID, "W1", undefined, "user");
    expect(r.sessionId(ID)).toBe("native-2");
    expect(heard(a, "W1")).toHaveLength(1);
    await r.dispose();
  });

  test("gone again at once: no loop, and one line however often it is tried; then all of it arrives", async () => {
    const a = new Agent();
    const r = await open(a);
    await rest(a);
    a.last.vanish();
    a.missing = true;
    for (const w of ["W1", "W2", "W3"]) expect(await r.send(ID, w, undefined, "user")).toEqual({ delivered: "queued" });
    await expect(r.send(ID, "P1", undefined, "partner")).rejects.toThrow("not installed");
    expect(failures()).toHaveLength(1);
    a.missing = false;
    await r.send(ID, "W4", undefined, "user");
    const all = a.read.join("\n");
    expect(["W1", "W2", "W3", "W4"].map((w) => all.split(w).length - 1)).toEqual([1, 1, 1, 1]);
    expect(all).not.toContain("P1"); // its sender has it back
    expect(all.indexOf("W1")).toBeLessThan(all.indexOf("W4"));
    await r.dispose();
  });

  test("a Stop on a session that is gone stops waiting for it", async () => {
    const a = new Agent();
    const r = await open(a);
    a.last.vanish();
    a.last.interrupt = async () => {
      throw new SessionGoneError("no such session");
    };
    await r.interrupt(ID);
    expect(core.tasks.get(ID)).toMatchObject({ attention: "blocked", residency: "parked" });
    await r.send(ID, "W1", undefined, "user");
    expect(heard(a, "W1")).toHaveLength(1);
    await r.dispose();
  });
});

describe("what was accepted outlives the session and the home", () => {
  test("words the agent took into its turn and never read are said to the next session, once", async () => {
    const a = new Agent();
    const r = await open(a);
    await r.send(ID, "W1", undefined, "user");
    await r.send(ID, "W2", "queue", "partner");
    a.last.exit(); // before its next step
    await waitFor(() => a.live.length === 2 && a.last.waiting.length + heard(a, "W").length === 2, "said again");
    a.last.end();
    expect([heard(a, "W1").length, heard(a, "W2").length]).toEqual([1, 1]);
    expect(heard(a, "W1")[0]).toContain(MAYBE_HAD);
    await r.dispose();
  });

  test("words it did read are not said again", async () => {
    const a = new Agent();
    const r = await open(a);
    await r.send(ID, "W1", undefined, "user");
    a.last.step();
    await waitFor(() => steps().some((e) => (e.body.raw as { read?: number[] })?.read), "read");
    a.last.exit();
    await waitFor(() => a.live.length === 2, "resumed");
    await Bun.sleep(20);
    a.last.end();
    expect(heard(a, "W1")).toHaveLength(1);
    await r.dispose();
  });

  test("words waiting for a Stop when the home restarts, whole however long they are", async () => {
    const a = new Agent();
    const r = await open(a);
    a.last.interrupt = async () => {}; // its end never comes
    await r.interrupt(ID);
    const long = `W1 ${"x".repeat(40_000)} END`;
    expect(await r.send(ID, long, undefined, "user", "c1")).toEqual({ delivered: "queued" });
    const r2 = await restart(r, a);
    await waitFor(() => heard(a, "W1").length || a.last.waiting.length, "sent after the restart");
    a.last.end();
    expect(heard(a, "W1")).toHaveLength(1);
    expect(heard(a, "W1")[0]).toContain(long);
    await r2.dispose();
  });

  test("a home that stops between the agent taking the words and writing it down asks again, and the agent is told", async () => {
    const a = new Agent();
    const r = await open(a);
    await rest(a);
    a.hang = true;
    void r.send(ID, "W1", undefined, "user").catch(() => {});
    await waitFor(() => heard(a, "W1").length === 1, "taken");
    const r2 = await restart(r, a);
    await waitFor(() => heard(a, "W1").length + a.last.waiting.length === 2, "asked again");
    a.last.end();
    expect(heard(a, "W1")[1]).toContain(MAYBE_HAD); // the one case where once can't be promised here
    await r2.dispose();
  });

  test("words the agent gives back when its turn is stopped are the next turn", async () => {
    const a = new Agent();
    const r = await open(a);
    await r.send(ID, "W1", undefined, "user");
    const [w] = a.last.waiting.splice(0);
    a.last.end("aborted");
    a.last.emit({ role: "system", raw: { kind: "input_dropped", reason: "turn_interrupted", inputId: w!.id } });
    await waitFor(() => heard(a, "W1").length === 1, "said again");
    await r.dispose();
  });

  test("a cancelled task hears nothing more, after a restart either", async () => {
    const a = new Agent();
    const r = await open(a);
    a.last.interrupt = async () => {};
    await r.interrupt(ID);
    await r.send(ID, "W1", undefined, "user");
    await r.drop(ID);
    const r2 = await restart(r, a);
    await r2.undrop!(ID).catch(() => {});
    await Bun.sleep(20);
    expect(heard(a, "W1")).toEqual([]);
    await r2.dispose();
  });
});

// ---------- a computer with a link that drops, its sessions kept (D1100), the real host, journal and ledger ----------

function computer(agent: Agent, at: string) {
  let up: ((f: any) => void) | undefined; // the home's end of the socket
  const store = openLinkStore(join(at, "link.db"), { boot: crypto.randomUUID() });
  const slink = createSessionLink({ store, overflow() {} });
  const host = createWorkerHost({ dataDir: join(at, "worker"), harness: agent, mainBase: "http://127.0.0.1:1", deviceToken: "t", journalLast: (k: string) => store.journal.last(k), send: (f: object) => slink.say(f) } as never);
  /** What core/src/workers.ts does for one worker, by one home. */
  function home() {
    const subs = new Map<string, { fn: (f: WorkerSessionFrame) => void; n: number }>();
    const asked = new Map<string, { req: any; ok(v: unknown): void; no(e: Error): void }>();
    const back = new Set<() => void>();
    const boot = crypto.randomUUID();
    let n = 0;
    let on = false;
    const ask = (req: any) => queueMicrotask(() => on && void slink.request(req, (f) => host.handle(f as never)));
    const hear = (f: any) => {
      if (f.t === "res") {
        const p = asked.get(f.id);
        slink.heard({ t: "got", id: f.id });
        asked.delete(f.id);
        return f.ok ? p?.ok(f.result) : p?.no(f.interrupted ? new DeviceOfflineError("vps") : heardError(f));
      }
      const s = subs.get(f.key);
      if (!s || f.n <= s.n) return;
      s.n = f.n;
      s.fn(f);
    };
    const link: WorkerLink = {
      id: "w1",
      name: "vps",
      online: () => on,
      numbered: () => true,
      call: ((op: string, args: unknown, _ms?: number, once?: string) => {
        if (!on) return Promise.reject(new DeviceOfflineError("vps"));
        const id = once ?? `${boot}:${++n}`;
        return new Promise((ok, no) => {
          const req = { t: "req", id, op, args };
          asked.set(id, { req, ok, no });
          ask(req);
        });
      }) as WorkerLink["call"],
      onSession(key, fn, from = 0) {
        subs.set(key, { fn, n: from });
        if (on) slink.heard({ t: "from", key, n: from });
        return () => subs.get(key)?.fn === fn && subs.delete(key);
      },
      ack: (key, k) => void (on && slink.heard({ t: "ack", key, n: k })),
      onOnline: (fn) => (back.add(fn), () => back.delete(fn)),
    };
    const h = {
      link,
      drop() {
        if (!on) return;
        on = false;
        up = undefined;
        slink.down();
        for (const [key, s] of subs) s.fn({ t: "away", key } as WorkerSessionFrame);
      },
      rise() {
        if (on) return;
        on = true;
        up = hear;
        slink.up((f) => void queueMicrotask(() => up === hear && hear(f)));
        for (const [key, s] of subs) s.fn({ t: "back", key } as WorkerSessionFrame), slink.heard({ t: "from", key, n: s.n });
        for (const p of asked.values()) ask(p.req); // under the same id
        for (const fn of [...back]) fn();
      },
      gone() {
        on = false;
        if (up === hear) (up = undefined), slink.down();
        subs.clear(), asked.clear(), back.clear();
      },
    };
    h.rise();
    return h;
  }
  return { home, close: async () => (await host.closeAll(), await Bun.sleep(5), store.close()) };
}

async function there(agent: Agent) {
  const pc = computer(agent, dir);
  let h = pc.home();
  core.workers = { link: (d) => (d === "vps" || d === "w1" ? h.link : undefined), list: () => [] };
  const o = { offlineGraceMs: 20, parkIdleMs: 0 };
  let r = createRunner(core, { ...o, newId: () => ID });
  await r.openTask({ persona: "p1", title: "t", brief: "b", place: { kind: "none", device: "vps" } });
  await r.whenStarted(ID);
  return {
    runner: () => r,
    drop: () => h.drop(),
    rise: () => h.rise(),
    async restart() {
      const was = r;
      const old = h;
      old.gone();
      await was.dispose();
      h = pc.home();
      r = createRunner(core, { ...o, newId: () => "never" });
    },
    async close() {
      await r.dispose();
      h.gone();
      await pc.close();
    },
  };
}

describe("on another computer", () => {
  test("a turn that had ended before it took the words never counts as having heard them", async () => {
    const a = new Agent();
    const w = await there(a);
    const r = w.runner();
    await Bun.sleep(5);
    a.lag = 5;
    a.last.end(); // the home hasn't heard of it yet
    await Promise.all([r.send(ID, "W1", undefined, "user"), r.send(ID, "W2", undefined, "user")]);
    a.last.exit(); // W1 began a turn; W2 waited in it, unread; the old turn's end is still to be heard
    await waitFor(() => a.live.length === 2, "resumed");
    await rest(a);
    expect(heard(a, "W2")).toHaveLength(1);
    await w.close();
  });

  test("a home that restarts with a send on its way asks again under the same id: run once, no note needed", async () => {
    const a = new Agent();
    const w = await there(a);
    await rest(a);
    let let_go!: () => void;
    const s = a.last;
    const send = s.send.bind(s);
    s.send = async (...x: Parameters<Sess["send"]>) => (await send(...x), await new Promise<void>((r) => (let_go = r)));
    void w.runner().send(ID, "W1", undefined, "user").catch(() => {});
    await waitFor(() => heard(a, "W1").length === 1, "taken there");
    await w.restart();
    await Bun.sleep(20);
    let_go();
    await waitFor(() => steps().some((e) => Array.isArray((e.body.raw as { carried?: number[] })?.carried)), "written down");
    a.last.end();
    await Bun.sleep(20);
    expect(a.live).toHaveLength(1); // the same session
    expect(heard(a, "W1")).toHaveLength(1);
    expect(heard(a, "W1")[0]).not.toContain(MAYBE_HAD);
    await w.close();
  });

  test("its link is away: the person's words wait and go when it is back; the partner hears it can't go", async () => {
    const a = new Agent();
    const w = await there(a);
    w.drop();
    expect(await w.runner().send(ID, "W1", undefined, "user")).toEqual({ delivered: "queued" });
    await expect(w.runner().send(ID, "P1", undefined, "partner")).rejects.toThrow("vps");
    w.rise();
    await waitFor(() => a.last.waiting.length === 1, "sent");
    a.last.end();
    expect(heard(a, "W1")).toHaveLength(1);
    expect(heard(a, "P1")).toEqual([]);
    await w.close();
  });
});

// ---------- all of it at random ----------

function dice(seed: number) {
  let x = seed * 2654435761;
  return (n: number) => {
    x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) | 0;
    return ((x ^ (x >>> 13)) >>> 0) % n;
  };
}

/** Every accepted word read, in the order accepted; twice only where the agent was told it might be. */
function check(a: Agent, accepted: string[], refused: string[], why: string, persons: Set<string>, exact = false) {
  const firsts = accepted.map((w) => a.read.findIndex((x) => x.includes(w)));
  expect({ why, lost: accepted.filter((_, i) => firsts[i]! < 0) }).toEqual({ why, lost: [] });
  for (const w of accepted) {
    const said = heard(a, w);
    if (exact) expect({ why, w, n: said.length }).toEqual({ why, w, n: 1 });
    for (const again of said.slice(1)) expect({ why, w, told: again.includes(MAYBE_HAD) }).toEqual({ why, w, told: true });
  }
  // An agent that takes nothing mid-turn: the person's words wait for the turn's end (D325), apart from the others'.
  for (const line of a.steer ? [accepted] : [accepted.filter((w) => persons.has(w)), accepted.filter((w) => !persons.has(w))]) {
    const at = line.map((w) => (a.read.findIndex((x) => x.includes(w)) + 1) * 1e6 + a.read.find((x) => x.includes(w))!.indexOf(w));
    expect({ why, order: at }).toEqual({ why, order: [...at].sort((x, y) => x - y) });
  }
  expect({ why, refused: refused.filter((w) => heard(a, w).length) }).toEqual({ why, refused: [] });
}

/** `DUCTER_WORDS_SEEDS=101-200` runs those; a seed that fails prints its Log. */
const [FIRST, LAST] = ((s) => [s[0]!, s[1] ?? s[0]!])((process.env.DUCTER_WORDS_SEEDS ?? "1-12").split("-").map(Number)) as [number, number];
for (const kind of ["here", "there"] as const)
  test(`any order of words, deaths, restarts${kind === "there" ? ", link drops" : ""}: nothing lost, doubled or out of order (${kind})`, async () => {
    for (let seed = FIRST; seed <= LAST; seed++) {
      rmSync(dir, { recursive: true, force: true });
      dir = mkdtempSync(join(tmpdir(), "ducter-words-"));
      core = fake(dir);
      const roll = dice(seed);
      const a = new Agent();
      a.steer = roll(4) !== 0;
      const w = kind === "there" ? await there(a) : undefined;
      let r = w ? w.runner() : await open(a);
      const log: string[] = [];
      const accepted: string[] = [];
      const refused: string[] = [];
      const persons = new Set<string>();
      let deaths = 0;
      const pending: Promise<unknown>[] = [];
      for (let i = 0; i < 24; i++) {
        const op = roll(12);
        const name = `<W${seed}.${i}>`;
        if (op < 6) {
          const from = (["user", "partner", "ducter"] as const)[roll(3)]!;
          log.push(`${from} ${name}`);
          // A queued order: the person's After this is held apart by design (D325), so only plain words here.
          const p = r.send(ID, name, undefined, from, name, undefined, from === "partner" && roll(2) ? { keep: true } : undefined);
          pending.push(p.catch(() => void refused.push(name)));
          accepted.push(name);
          if (from === "user") persons.add(name);
          if (roll(2)) await p.catch(() => {});
        } else if (op === 6) log.push("step"), a.last.step();
        else if (op === 7) log.push("end"), a.last.end();
        else if (op === 8) log.push("exit"), deaths++, a.last.exit();
        else if (op === 9) log.push(w ? "drop" : "vanish"), w ? w.drop() : (deaths++, a.last.vanish());
        else if (op === 10) log.push("rise"), w?.rise();
        else {
          log.push("restart");
          if (!w) deaths++;
          pending.length = 0; // whoever asked the old home hears nothing more
          if (w) await w.restart(), (r = w.runner());
          else r = await restart(r, a);
        }
        if (roll(2)) await Bun.sleep(roll(4));
      }
      w?.rise();
      accepted.push(`<W${seed}.last>`); // a session nobody hears from is noticed by the next words
      pending.push(r.send(ID, `<W${seed}.last>`, undefined, "ducter"));
      await Promise.race([Promise.all(pending), Bun.sleep(3000)]);
      // It goes on working until nothing is left to hear.
      for (let quiet = 0, n = -1, t0 = Date.now(); quiet < 6 && Date.now() - t0 < 5000; ) {
        await Bun.sleep(5);
        a.last.end();
        // Its card says it couldn't carry on: the one way on is the person's Try again.
        if (core.tasks.get(ID)?.attention === "failed" && !a.last.turn) await r.reopen!(ID).catch(() => {});
        quiet = a.read.length === n && !a.last.waiting.length && a.last.state === "live" ? quiet + 1 : 0;
        n = a.read.length;
      }
      try {
        check(a, accepted.filter((x) => !refused.includes(x)), refused, `${kind} seed ${seed}: ${log.join(", ")}`, persons, !!w && !deaths);
      } catch (err) {
        for (const e of core.events) console.log(e.seq, e.kind, JSON.stringify({ ...(e.body as object), taskId: undefined }).slice(0, 260));
        throw err;
      }
      w ? await w.close() : await r.dispose();
    }
  }, 60_000 + (LAST - FIRST) * 3000);

test("the note that it may have had them is said only when it may: never after a start that failed, again once a session opened (D1155)", () => {
  const e = (seq: number, raw: object, text?: string) => ({ seq, kind: "task_event", body: { taskId: ID, role: text ? "user" : "system", from: text ? "user" : "runner", ...(text ? { text } : {}), raw } }) as unknown as LogEvent;
  const accepted = e(1, { delivered: "turn", owed: true }, "go");
  expect(owedFrom([accepted]).owed[0]!.maybe).toBe(true);
  expect(owedFrom([accepted, e(2, { unsent: [1] })]).owed[0]!.maybe).toBe(false);
  expect(owedFrom([accepted, e(2, { unsent: [1] }), e(3, { open: { ms: 1 } })]).owed[0]!.maybe).toBe(true);
});
