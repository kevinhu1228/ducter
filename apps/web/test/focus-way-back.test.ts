// D1121: 专注 / Focus from the real client: seen before it is looked for, and never without a way back.
// The author picked it on a phone and could reach no other view again: the choice stood on the board
// alone, and the board, on a device that looks at Tasks in 专注, opened the desk again.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { A } from "../src/app.ts";
import { focusOffered, listOffered, looksShown } from "../src/focus.tsx";
import { CHROME, withChrome, type Tab } from "./chrome-probe.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise<number>((ok) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const { port } = s.address() as { port: number };
    s.close(() => ok(port));
  });
});

test("专注 is offered from the first task, 列表 from eight, and neither with nothing at hand", () => {
  const was = A.S.board;
  try {
    const n = (k: number) => (A.S.board = () => ({ lanes: [Array.from({ length: k }, (_, i) => ({ id: `t${i}` })), [], [], [], []] }) as never);
    n(0), expect([focusOffered(), listOffered(), looksShown()]).toEqual([false, false, false]);
    n(1), expect([focusOffered(), listOffered(), looksShown()]).toEqual([true, false, true]);
    n(8), expect([focusOffered(), listOffered(), looksShown()]).toEqual([true, true, true]);
  } finally {
    A.S.board = was;
  }
});

type Seen = { hash: string; at: { label: string; on: boolean; x: number; y: number; w: number; h: number }[]; spill: number; empty: boolean; mode: string | null };
const SEEN = `(() => {
  const at = [...document.querySelectorAll(".looks-row .seg button, .top.crumbs .seg button")].map((b) => { const r = b.getBoundingClientRect(); return { label: b.textContent, on: b.classList.contains("on"), x: r.x, y: r.y, w: r.width, h: r.height }; });
  return { hash: location.hash, at, spill: document.documentElement.scrollWidth - innerWidth, empty: !!document.querySelector(".focus-empty h2"), mode: localStorage.getItem("ducter.onhand.mode") };
})()`;

describe.if(!!CHROME)("in the real client", () => {
  const kids: ChildProcess[] = [];
  const dir = mkdtempSync(join(tmpdir(), "focus-way-back-"));
  const url: Record<string, string> = {};
  beforeAll(async () => {
    // focus: two pinned groups and a pinned task; before: a week of tasks and no pin yet.
    for (const state of ["focus", "before"]) {
      const port = await freePort();
      kids.push(spawn("bun", [join(import.meta.dir, "../demo-sidebar.ts")], { env: { ...process.env, GH_CONFIG_DIR: dir, DUCTER_PORT: String(port), DUCTER_DATA_DIR: mkdtempSync(join(dir, state)), DEMO_LANG: "en", DEMO_MEM: "none", DEMO_STATE: state }, stdio: "ignore" }));
      url[state] = `http://127.0.0.1:${port}`;
    }
    for (const u of Object.values(url)) {
      for (let i = 0; ; i++) {
        if (await fetch(`${u}/health`).then((r) => r.ok, () => false)) break;
        if (i > 500) throw new Error("the demo did not start");
        await sleep(100);
      }
    }
  }, 60_000);
  afterAll(() => {
    for (const k of kids) k.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  });

  const until = async (tab: Tab, what: string, ok: (s: Seen) => boolean): Promise<Seen> => {
    let s: Seen | undefined;
    for (let i = 0; i < 100; i++) {
      s = await tab.probe<Seen>(SEEN).catch(() => undefined);
      if (s && ok(s)) return s;
      await sleep(50);
    }
    throw new Error(`${what}: ${JSON.stringify(s)}`);
  };
  const press = (tab: Tab, label: string) => tab.probe(`([...document.querySelectorAll(".looks-row .seg button, .top.crumbs .seg button")].find((b) => b.textContent === ${JSON.stringify(label)}).click(), 1)`);
  const on = (label: string) => (s: Seen) => s.at.some((b) => b.label === label && b.on);

  for (const w of [320, 390, 744, 1000, 1366]) {
    test(`${w}: into Focus and back, after a reload and by Back too`, async () => {
      await withChrome(async (tab) => {
        await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 844, deviceScaleFactor: 1, mobile: w < 1000 });
        const board = w < 1000 ? "onhand" : "onhand/full";
        for (const state of ["focus", "before"]) {
          const u = url[state]!;
          await tab.open(`${u}/app?a=${w}`, "!!document.querySelector('header.top')");
          await tab.probe(`(localStorage.clear(), localStorage.setItem("ducter.lang", "en"), 1)`);
          await tab.open(`${u}/app?b=${w}`, "!!document.querySelector('header.top')");
          await tab.probe(`(location.hash = ${JSON.stringify(board)}, 1)`);
          const first = await until(tab, "the board", on("Overview"));
          expect(first.at.map((b) => b.label)).toEqual(["Overview", "List", "Focus"]);

          await press(tab, "Focus");
          const inFocus = (s: Seen) => on("Focus")(s) && (state === "focus" ? s.hash.startsWith("#task=") : s.empty);
          const there = await until(tab, `${state}: Focus`, inFocus);
          // One place: nothing moves under the finger, nothing is cut, each is a full touch on a phone.
          for (const [i, b] of there.at.entries()) {
            expect({ w, state, moved: Math.abs(b.x - first.at[i]!.x) > 3 || Math.abs(b.y - first.at[i]!.y) > 1 }).toEqual({ w, state, moved: false });
            expect(b.x >= 0 && b.x + b.w <= w).toBe(true);
            if (w < 1000) expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44);
          }
          expect(there.spill).toBeLessThanOrEqual(0);

          // Opened again in Focus (the place's own link, as a phone opens Tasks), the way out is there.
          await tab.open(`${u}/app?c=${w}#${board}`, "!!document.querySelector('header.top')");
          await until(tab, `${state}: opened again`, (s) => inFocus(s) && s.at.length === 3);
          await press(tab, "Overview");
          await until(tab, `${state}: Overview from Focus`, (s) => on("Overview")(s) && s.hash === `#${board}`);
          await press(tab, "Focus");
          await until(tab, `${state}: Focus again`, inFocus);
          await press(tab, "List");
          await until(tab, `${state}: List from Focus`, (s) => on("List")(s) && s.hash === `#${board}`);

          // The system's Back leaves Tasks; it never lands on a board that opens Focus again.
          await tab.open(`${u}/app?d=${w}`, "!!document.querySelector('header.top')");
          await tab.probe(`(location.hash = ${JSON.stringify(board)}, 1)`);
          await until(tab, "the list", on("List"));
          await press(tab, "Focus");
          await until(tab, `${state}: Focus`, inFocus);
          await tab.probe("(history.back(), 1)");
          await until(tab, `${state}: Back from Focus`, (s) => s.hash === "");
          await sleep(300);
          expect((await tab.probe<Seen>(SEEN)).hash).toBe("");
        }
      });
    }, 60_000);
  }
});
