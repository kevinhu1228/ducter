// D1153: the Auto page. The home's sheets are parted at the door (an Auto, or a task that follows one
// thing), the words of the top sentence and of a row's one fact, and where going up leads.
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import type { KeepSheet } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";

const g = globalThis as any;
const had = { location: g.location, history: g.history, scrollTo: g.scrollTo };
let A: any, S: any, ar: typeof import("../src/auto-roster.tsx"), kp: typeof import("../src/keep.tsx");
beforeAll(async () => {
  g.location = { hash: "", pathname: "/" };
  g.history = { length: 1, pushState: (_: unknown, __: string, h: string) => void (g.location.hash = h), replaceState() {} };
  g.scrollTo = () => {};
  A = (await import("../src/app.ts")).A;
  S = (await import("../src/store.ts")).Store;
  kp = await import("../src/keep.tsx");
  ar = await import("../src/auto-roster.tsx");
});
let kept: any;
beforeEach(() => {
  kept ??= { S: A.S, L: A.L, draft: A.draft, fill: A.fillComposer, changed: A.changed };
  A.changed = () => {};
  A.S = new S();
  A.L = strings("en");
});
afterAll(() => {
  Object.assign(A, { S: kept.S, L: kept.L, draft: kept.draft, fillComposer: kept.fill, changed: kept.changed });
  kp.K.open = "";
  Object.assign(g, had);
});

const sheet = (id: string, o: Partial<KeepSheet> = {}): KeepSheet =>
  ({ id, title: id, life: "on", run: "same", wakes: [{ kind: "every", everyMs: 60_000 }], roundsRun: 1, items: [], taskIds: [], asks: 0, week: 0, since: "2026-12-01T00:00:00Z", ...o }) as KeepSheet;
const onHand = (o: object) => A.S.apply({ t: "on_hand", onHand: { tasks: [], waiters: [], ...o } });

test("a task that follows one thing is no Auto: not listed, not counted, found by its task", () => {
  onHand({ keeps: [sheet("a", { duty: "standing" }), sheet("old"), sheet("f", { duty: "following", taskIds: ["t1"] }), sheet("p", { life: "paused" })] });
  expect(A.S.onHand.keeps.map((k: KeepSheet) => k.id)).toEqual(["a", "old", "p"]);
  expect(A.S.followOf("t1")?.id).toBe("f");
  expect(A.S.followOf("t2")).toBeUndefined();
  expect(ar.rosterNow().onDuty).toBe(2);
});

test("the top is one sentence, in both languages", () => {
  const say = (o: object) => ar.rosterWords({ onDuty: 0, needs: 0, bad: 0, paused: [], ...o }).replace(/\u00a0/g, " ");
  expect(say({ onDuty: 3 })).toBe("3 on duty, all well.");
  expect(say({ onDuty: 6, needs: 1, bad: 1 })).toBe("6 on duty, 1 needs you, 1 had trouble.");
  expect(say({ paused: [1, 2] })).toBe("None on duty, 2 paused.");
  A.L = strings("zh");
  expect(say({ onDuty: 3 })).toBe("3 个 Auto 在岗，一切正常。");
  expect(say({ onDuty: 6, needs: 2, bad: 1 })).toBe("6 个 Auto 在岗，2 个在等你，1 个出了问题。");
});

test("a failed round is said by its day", () => {
  const now = new Date(2026, 11, 25, 20, 0).getTime();
  const at = (d: number) => new Date(2026, 11, d, 7, 30).toISOString();
  expect(ar.factWords({ kind: "failed", at: at(25) }, undefined, now)).toBe("Today's 7:30 round failed");
  expect(ar.factWords({ kind: "failed", at: at(24) }, undefined, now)).toBe("Yesterday's round failed");
  expect(ar.factWords({ kind: "asks", text: "Ship it?" })).toBe("Ship it?");
});

test("going up: a task's rounds to the task, from the Auto page back to it, else to Tasks", () => {
  onHand({ keeps: [sheet("a"), sheet("f", { duty: "following", taskIds: ["t1"] })] });
  Object.assign(kp.K, { open: "f", fromAutos: false });
  expect(kp.keepUp().label).toBe("This task");
  Object.assign(kp.K, { open: "a", fromAutos: true });
  expect(kp.keepUp().label).toBe("Auto");
  Object.assign(kp.K, { open: "a", fromAutos: false });
  expect(kp.keepUp().label).toBe("All tasks");
});

test("New Auto and an example keep a draft already typed", () => {
  let said = "";
  A.fillComposer = (w: string) => void (said = w);
  A.draft = "";
  ar.startAuto("Every weekday at 9");
  expect(said).toBe("Every weekday at 9");
  A.draft = "Half a thought ";
  ar.startAuto("Every weekday at 9");
  expect(said).toBe("Half a thought\nEvery weekday at 9");
});

test("only a home from before Autos keeps the old list", () => {
  onHand({ routines: [{ routineId: "r", state: "active" }] });
  expect(A.S.beforeAutos).toBe(true);
  onHand({ keeps: [], routines: [{ routineId: "r", state: "active" }] });
  expect(A.S.beforeAutos).toBe(false);
});
