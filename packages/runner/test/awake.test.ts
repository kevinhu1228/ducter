// D1149: a computer with a turn running doesn't idle to sleep; it is let go after, and on a low battery.
import { expect, test } from "bun:test";
import { createAwake, lowBattery } from "../src/awake.ts";

function setup() {
  const s = { working: false, low: false, now: 0, held: 0, taken: 0, dead: false };
  const a = createAwake(() => s.working, {
    hold: () => (s.held++, s.taken++, (s.dead = false), { stop: () => void s.held--, ended: () => s.dead }),
    low: async () => s.low,
    now: () => s.now,
  });
  return { s, a };
}

test("held while a turn runs and between two turns; let go a minute after", async () => {
  const { s, a } = setup();
  await a.look();
  expect(s.held).toBe(0);
  s.working = true;
  await a.look();
  await a.look();
  expect([s.held, s.taken]).toEqual([1, 1]);
  s.working = false;
  s.now = 30_000;
  await a.look();
  expect(s.held).toBe(1);
  s.now = 61_000;
  await a.look();
  expect(s.held).toBe(0);
});

test("a low battery lets the computer sleep, and power takes it up again", async () => {
  const { s, a } = setup();
  s.working = true;
  await a.look();
  s.low = true;
  await a.look();
  expect(s.held).toBe(0);
  s.low = false;
  await a.look();
  expect(s.held).toBe(1);
  a.stop();
  await a.look();
  expect(s.held).toBe(0);
});

test("the helper that ended by itself is started again", async () => {
  const { s, a } = setup();
  s.working = true;
  await a.look();
  s.dead = true;
  await a.look();
  expect(s.taken).toBe(2);
});

test("pmset's words", () => {
  const on = (power: string, pct: number) => `Now drawing from '${power}'\n -InternalBattery-0 (id=1)\t${pct}%; discharging; 1:02 remaining present: true\n`;
  expect(lowBattery(on("Battery Power", 19))).toBe(true);
  expect(lowBattery(on("Battery Power", 60))).toBe(false);
  expect(lowBattery(on("AC Power", 5))).toBe(false);
  expect(lowBattery("Now drawing from 'AC Power'\n")).toBe(false);
});
