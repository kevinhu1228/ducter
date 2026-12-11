// D293: a worker's socket liveness and its sessions through a drop, on a fake clock.
import { expect, test } from "bun:test";
import { closeCause, createHold, createOutage, createPinger, dialDeadline, jittered, spanOf, stampConsole, stampLines, type Clock } from "../src/uplink.ts";

function fakeClock(): Clock & { advance(ms: number): void; at: number } {
  let id = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const c = {
    at: 0,
    now: () => c.at,
    setTimeout: (fn: () => void, ms: number) => (timers.set(++id, { at: c.at + ms, fn }), id),
    clearTimeout: (t: unknown) => void timers.delete(t as number),
    advance(ms: number) {
      const end = c.at + ms;
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        c.at = Math.max(c.at, next[1].at); // a late timer fires late (a computer that slept)
        next[1].fn();
      }
      c.at = end;
    },
  };
  return c;
}

test("the pinger pings every 15 s and closes a socket the home stopped answering after 45 s", () => {
  const c = fakeClock();
  let pings = 0;
  const killed: string[] = [];
  const p = createPinger({ clock: c, ping: () => pings++, kill: (w) => killed.push(w) });
  p.start();
  c.advance(15_000);
  p.heard(); // the pong
  c.advance(30_000);
  expect(pings).toBe(3);
  expect(killed).toEqual([]);
  c.advance(30_000); // 60 s since the last answer
  expect(killed).toEqual(["silent"]);
});

test("the pinger redials at once after the computer slept (its tick came far too late)", () => {
  const c = fakeClock();
  const killed: string[] = [];
  const p = createPinger({ clock: c, ping: () => {}, kill: (w) => killed.push(w) });
  p.start();
  // Asleep for 10 minutes: the timer fires once, late.
  c.at += 10 * 60_000;
  c.advance(0);
  expect(killed).toEqual(["woke"]);
});

test("the hold keeps what sessions say while the socket is down and flushes it in order on welcome", () => {
  const c = fakeClock();
  let expired = 0;
  const h = createHold({ clock: c, expire: () => void expired++ });
  const sent: any[] = [];
  h.up((f) => sent.push(f));
  h.send({ t: "ev", key: "k1", n: 1 });
  h.down(1);
  h.send({ t: "ev", key: "k1", n: 2 });
  h.send({ t: "res", id: 9 }); // an answer to a request that went with the socket: dropped
  h.send({ t: "end", key: "k2" });
  expect(h.held(["k1"])).toEqual(["k1", "k2"]);
  c.advance(60_000);
  h.up((f) => sent.push(f));
  expect(sent).toEqual([{ t: "ev", key: "k1", n: 1 }, { t: "ev", key: "k1", n: 2 }, { t: "end", key: "k2" }]);
  c.advance(120_000);
  expect(expired).toBe(0);
});

test("past the 2-minute grace the sessions close (the home resumes them by id later)", () => {
  const c = fakeClock();
  let expired = 0;
  const h = createHold({ clock: c, expire: () => void expired++ });
  h.down(2);
  h.send({ t: "ev", key: "k1" });
  c.advance(119_000);
  expect(expired).toBe(0);
  c.advance(2_000);
  expect(expired).toBe(1);
  expect(h.held([])).toEqual([]);
  // Nothing to hold: no grace at all.
  const g = createHold({ clock: c, expire: () => void expired++ });
  g.down(0);
  expect(g.holding()).toBe(false);
});

test("too much said during the grace ends it early rather than growing without bound", () => {
  const c = fakeClock();
  let expired = 0;
  const h = createHold({ clock: c, expire: () => void expired++, maxFrames: 3 });
  h.down(1);
  for (let i = 0; i < 4; i++) h.send({ t: "ev", key: "k1", i });
  expect(expired).toBe(1);
});

// D-PENDING-LINK (research/316): a tick late by less than the home's own 45 s is not a verdict.
test("a tick 20 s late (a busy computer) pings and looks again instead of cutting a live socket", () => {
  const c = fakeClock();
  let pings = 0;
  const killed: string[] = [];
  const stalls: number[] = [];
  const p = createPinger({ clock: c, ping: () => pings++, kill: (w) => killed.push(w), stalled: (ms) => stalls.push(ms) });
  p.start();
  // The event loop was blocked: the 15 s tick runs 20 s late; the home's pong was waiting unread.
  c.at += 35_000;
  c.advance(0);
  expect(killed).toEqual([]);
  expect(stalls).toEqual([20_000]);
  expect(pings).toBe(1);
  p.heard(); // the frames read once the loop was free
  c.advance(5_000); // the look again: alive, back on the 15 s rhythm
  expect(pings).toBe(2);
  for (let i = 0; i < 4; i++) c.advance(15_000), p.heard();
  expect(killed).toEqual([]);
  expect(pings).toBe(6);
});

test("after a late tick, a home that really stopped answering is still cut, on the usual 45 s", () => {
  const c = fakeClock();
  const killed: string[] = [];
  const p = createPinger({ clock: c, ping: () => {}, kill: (w) => killed.push(w), stalled: () => {} });
  p.start(); // heard at 0
  c.at += 35_000; // the tick at 15 s runs at 35 s
  c.advance(0);
  expect(killed).toEqual([]);
  c.advance(9_000); // 44 s: not yet
  expect(killed).toEqual([]);
  c.advance(20_000);
  expect(killed).toEqual(["silent"]);
});

test("a tick late by the home's dead time or more still redials at once (it let the socket go)", () => {
  const c = fakeClock();
  const killed: string[] = [];
  const p = createPinger({ clock: c, ping: () => {}, kill: (w) => killed.push(w), stalled: () => {} });
  p.start();
  c.at += 15_000 + 45_000;
  c.advance(0);
  expect(killed).toEqual(["woke"]);
});

test("the wait before a dial is jittered between half and all of the backoff", () => {
  expect(jittered(8000, () => 0)).toBe(4000);
  expect(jittered(8000, () => 1)).toBe(8000);
  expect(jittered(1000, () => 0.5)).toBe(750);
});

test("an outage is said once when it starts and once when it ends, never a line per retry", () => {
  const c = { now: () => at };
  let at = 0;
  const lines: string[] = [];
  const o = createOutage({ clock: c, down: (cause, up) => lines.push(`down ${cause} up ${up}`), back: (after, tries, cause) => lines.push(`back ${after} tries ${tries} ${cause}`) });
  o.up(); // first welcome: nothing to say
  at = 3 * 3600_000 + 2 * 60_000;
  o.closed("close 1006");
  at += 1000;
  o.closed("close 1006");
  at += 2000;
  o.closed("close 1006");
  at += 89_000;
  o.up();
  expect(lines).toEqual(["down close 1006 up 3 h 2 m", "back 1 m 32 s tries 3 close 1006"]);
  expect(o.outage()).toBeUndefined();
});

test("a close says its code and reason, or what this side meant by closing it", () => {
  expect(closeCause({ code: 1006, reason: "" })).toBe("close 1006");
  expect(closeCause({ code: 4000, reason: "replaced" })).toBe("close 4000 replaced");
  expect(closeCause({ code: 4000, reason: "silent" }, "no answer from the home for 45 s")).toBe("no answer from the home for 45 s");
  expect(closeCause(undefined)).toBe("close ?");
  expect(spanOf(4_400)).toBe("4 s");
});

test("every line written to a log file starts with its ISO time, across writes that split lines", () => {
  const out: string[] = [];
  const stream = { write: (c: unknown) => (out.push(String(c)), true) };
  const when = new Date("2026-12-11T00:25:52.552Z");
  stampLines(stream, () => when);
  stream.write("one\ntwo ");
  stream.write("still two\n");
  stream.write(new TextEncoder().encode("three\n"));
  expect(out.join("")).toBe("2026-12-11T00:25:52.552Z one\n2026-12-11T00:25:52.552Z two still two\n2026-12-11T00:25:52.552Z three\n");
});

test("console lines go through the stamped streams, formatted as console formats them", () => {
  const out: string[] = [];
  const err: string[] = [];
  const c = { log: console.log, info: console.info, warn: console.warn, error: console.error };
  stampConsole(c, { write: (x) => (out.push(String(x)), true) }, { write: (x) => (err.push(String(x)), true) });
  c.log("Connected to %s as %s.", "https://hel.example", "M3");
  c.error("failed", 3);
  expect(out).toEqual(["Connected to https://hel.example as M3.\n"]);
  expect(err).toEqual(["failed 3\n"]);
});

test("a dial that never opens is given up after 30 s; one that opens in time is not", () => {
  const c = fakeClock();
  let gaveUp = 0;
  dialDeadline({ clock: c, giveUp: () => void gaveUp++ });
  c.advance(29_999);
  expect(gaveUp).toBe(0);
  c.advance(1);
  expect(gaveUp).toBe(1);
  const opened = dialDeadline({ clock: c, giveUp: () => void gaveUp++ });
  c.advance(1000);
  opened();
  c.advance(60_000);
  expect(gaveUp).toBe(1);
});
