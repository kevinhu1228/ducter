// D343: one task to the next at the same level is not a move in depth. No card flies into the
// task's head, and the new task fades in place, quickly, with no travel; the level moves (deeper,
// back) keep D290's hero. D1154: no press is lost while a move draws.
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { navMove, pressThrough, swapIn } from "../src/nav.ts";

const g = globalThis as Record<string, unknown>;
const saved = g.document;
const had = { getComputedStyle: g.getComputedStyle, MouseEvent: g.MouseEvent };
afterEach(() => {
  g.document = saved;
  Object.assign(g, had);
});

/** A document with one row and one head for the task, recording each name it is given. */
function fakeDoc() {
  const names: string[] = [];
  const el = () => ({ style: { setProperty: (_: string, v: string) => names.push(v), removeProperty: () => {} } });
  const one = [el()];
  g.document = {
    visibilityState: "visible",
    documentElement: { dataset: {} as Record<string, string> },
    querySelectorAll: () => one,
    startViewTransition: (cb: () => Promise<void> | void) => {
      const done = Promise.resolve(cb());
      return { finished: done.then(() => {}) };
    },
  };
  return names;
}

describe("one task to the next (D343, D1154)", () => {
  test("a level move keeps its hero; one task to the next runs no view transition, so the next press lands", async () => {
    const names = fakeDoc();
    let applied = 0;
    navMove("deeper", () => applied++, "t_keys");
    await new Promise((r) => setTimeout(r, 5));
    expect(names).toContain("hero");
    let ran = 0;
    const faded: unknown[] = [];
    const doc = g.document as Record<string, unknown>;
    doc.startViewTransition = () => ran++;
    let shown = false;
    doc.querySelector = () => (shown ? { animate: (k: unknown, o: unknown) => faded.push([k, o]) } : null);
    g.getComputedStyle = () => ({ getPropertyValue: () => "140ms" });
    swapIn(() => {
      applied++;
      shown = true;
    }, "t_keys");
    expect(applied).toBe(2); // at once
    await new Promise((r) => setTimeout(r, 5));
    expect([ran, faded]).toEqual([0, [[[{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" }]]]);
    // One already on screen (its column only takes the focus) never blinks.
    swapIn(() => {}, "t_keys");
    await new Promise((r) => setTimeout(r, 5));
    expect(faded).toHaveLength(1);
    expect(readFileSync(new URL("../static/app.css", import.meta.url), "utf8")).toMatch(/--t-switch:\s*140ms;/);
  });

  test("a press while a level move draws ends it and goes to what is under it", async () => {
    fakeDoc();
    const doc = g.document as Record<string, unknown> & { documentElement: object };
    let done = () => {};
    const clicks: Event[] = [];
    doc.startViewTransition = (cb: () => unknown) => (cb(), { finished: new Promise<void>((r) => (done = r)), skipTransition: () => done() });
    doc.elementFromPoint = () => ({ dispatchEvent: (e: Event) => clicks.push(e) });
    g.MouseEvent ??= class extends Event {};
    navMove("deeper", () => {});
    const e = { target: doc.documentElement, clientX: 4, clientY: 5 } as unknown as MouseEvent;
    pressThrough(e);
    await new Promise((r) => setTimeout(r, 5));
    expect(clicks.map((x) => x.type)).toEqual(["click"]);
    pressThrough(e); // nothing under way: the page's own click
    await new Promise((r) => setTimeout(r, 5));
    expect(clicks).toHaveLength(1);
  });
});
