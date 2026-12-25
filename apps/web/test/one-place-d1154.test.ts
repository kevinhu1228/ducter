// D1154: Tasks is one place. From the real client in Chrome: a press on any sidebar row opens its task,
// and every place has a drawn, tappable way out at every width (the author was stuck in 专注 on a phone,
// saw one pinned task there, and pressed a pinned task that did nothing).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHROME, withChrome, type Tab } from "./chrome-probe.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise<number>((ok) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const { port } = s.address() as { port: number };
    s.close(() => ok(port));
  });
});

describe.if(!!CHROME)("in the real client", () => {
  let kid: ChildProcess;
  const dir = mkdtempSync(join(tmpdir(), "one-place-"));
  let url = "";
  beforeAll(async () => {
    const port = await freePort();
    kid = spawn("bun", [join(import.meta.dir, "../demo-one-row.ts")], { env: { ...process.env, GH_CONFIG_DIR: dir, DUCTER_PORT: String(port), DUCTER_DATA_DIR: mkdtempSync(join(dir, "home")), DEMO_LANG: "en", DEMO_GROUPS: "1", DEMO_ASKS: "1" }, stdio: "ignore" });
    url = `http://127.0.0.1:${port}`;
    for (let i = 0; !(await fetch(`${url}/health`).then((r) => r.ok, () => false)); i++) {
      if (i > 500) throw new Error("the demo did not start");
      await sleep(100);
    }
  }, 60_000);
  afterAll(() => {
    kid?.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  });

  const until = async (tab: Tab, what: string, js: string) => {
    for (let i = 0; i < 120; i++) {
      if (await tab.probe<boolean>(`!!(${js})`).catch(() => false)) return;
      await sleep(50);
    }
    throw new Error(`${what}: ${await tab.probe("location.hash + ' ' + document.body.innerText.slice(0, 200)")}`);
  };
  /** A real press at the middle of what is drawn there; it fails when something else is on top. */
  const press = async (tab: Tab, find: string, modifiers = 0) => {
    let at: { x: number; y: number; hit: boolean; w: number; h: number } | null = null;
    // A level move draws over the page for a moment: wait for the page itself to be there.
    for (let i = 0; i < 40 && !at?.hit; i++) {
      if (i) await sleep(25);
      at = await tab.probe<{ x: number; y: number; hit: boolean; w: number; h: number } | null>(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: "nearest", inline: "nearest" }); const r = e.getBoundingClientRect(); const x = r.x + Math.min(r.width / 2, 40), y = r.y + r.height / 2; const h = document.elementFromPoint(x, y); return { x, y, w: r.width, h: r.height, hit: !!h && e.contains(h) }; })()`);
    }
    expect({ find, there: !!at, hit: at?.hit }).toEqual({ find, there: true, hit: true });
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at!.x, y: at!.y, ...(type === "mouseMoved" ? {} : { button: "left", clickCount: 1, modifiers }) });
    return at!;
  };
  const start = async (tab: Tab, w: number, hash: string, keep: Record<string, string> = {}) => {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 1000 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 1000 });
    await tab.open(`${url}/app?a=${Math.random()}`, "!!document.querySelector('header.top')");
    await tab.probe(`(localStorage.clear(), Object.entries(${JSON.stringify({ "ducter.lang": "en", ...keep })}).forEach(([k, v]) => localStorage.setItem(k, v)), 1)`);
    await tab.open(`${url}/app?b=${Math.random()}`, "!!document.querySelector('header.top')");
    await tab.probe(`(location.hash = ${JSON.stringify(hash)}, 1)`);
  };
  const isAll = `/^#onhand/.test(location.hash) && document.querySelector(".onhand-list")`;

  test("every row of the sidebar opens its task: pinned, in a group, already open, at work, finished", async () => {
    await withChrome(async (tab) => {
      await start(tab, 1400, "onhand/full");
      await until(tab, "the sidebar", `document.querySelectorAll(".sb-row[data-sb]").length > 12`);
      const rows = await tab.probe<string[]>(`[...document.querySelectorAll(".sb .sb-row")].map((e) => e.getAttribute("data-sb")).filter((k) => /^(sub:)?task:|^group:/.test(k ?? ""))`);
      expect(rows.length > 12 && rows.some((k) => k.startsWith("group:")) && rows.some((k) => k.startsWith("task:"))).toBe(true);
      for (const k of rows) {
        const row = `document.querySelector('.sb .sb-row[data-sb="${k}"] .sb-main')`;
        const id = k.replace(/^(sub:)?\w+:/, "");
        const open = k.startsWith("group:") ? `document.querySelectorAll(".desk-col .ftabs").length > 0 && location.hash.startsWith("#task=")` : `location.hash.startsWith("#task=${id}") && document.querySelector('.desk-col[data-col="${id}"]')`;
        await press(tab, row);
        await until(tab, `pressed ${k}`, open);
        await press(tab, row); // the one already open: it stays open, never nothing or another place
        await until(tab, `pressed ${k} again`, open);
      }
    });
  }, 90_000);

  test("⌘-click puts a task beside, as a pinned group with one Undo that takes it all back", async () => {
    await withChrome(async (tab) => {
      await start(tab, 1400, "task=d1/full");
      await until(tab, "the task alone", `document.querySelector(".desk-col.lone") && !document.querySelector(".desk-col .ftabs")`);
      const sb = `document.querySelectorAll('.sb-row[data-sb^="group:"]').length`;
      const before = await tab.probe<number>(sb);
      await press(tab, `document.querySelector('.sb-row[data-sb="task:d5"] .sb-main')`, process.platform === "darwin" ? 4 : 2);
      await until(tab, "two columns", `document.querySelectorAll(".desk-col .ftabs").length === 2 && document.querySelector(".toast button") && ${sb} === ${before + 1}`);
      await press(tab, `document.querySelector(".toast button")`);
      await until(tab, "undone", `document.querySelector(".desk-col.lone") && ${sb} === ${before} && location.hash.startsWith("#task=d1")`);
    });
  }, 60_000);

  for (const w of [320, 390, 744, 1000, 1366])
    test(`${w}: from a task and a layout back to everything, and on to the conversation, by what is drawn`, async () => {
      const full = w >= 1000 ? "/full" : "";
      await withChrome(async (tab) => {
        // A device that looked at Tasks in 专注 lands on a layout once, and All tasks is one press away.
        await start(tab, w, "", { "ducter.onhand.mode": "focus" });
        await tab.probe(`(location.hash = "onhand${full}", 1)`);
        await until(tab, "Tasks", `document.querySelector(".onhand-list, .task-page")`);
        const toAll = w >= 1000 ? `document.querySelector('.sb-place[data-place="all"] .sb-main')` : `document.querySelector(".pin-tabs .ftab.all .ftab-b")`;
        for (const at of ["d1", "w3"]) {
          await tab.probe(`(location.hash = "task=${at}${full}", 1)`);
          await until(tab, `task ${at}`, `location.hash.startsWith("#task=${at}") && document.querySelector(".task-page")`);
          const b = await press(tab, toAll);
          if (w < 1000) expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44);
          await until(tab, `${at}: All tasks`, isAll);
        }
        expect(await tab.probe<number>("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
        if (w < 1000) {
          // Everything pinned is in the one row, each opens, and the row stays.
          const tabs = await tab.probe<string[]>(`[...document.querySelectorAll(".pin-tabs .ftab")].map((e) => e.dataset.tab)`);
          expect(tabs).toEqual(["", "w1", "g1", "w3", "w6", "w4", "w5", "w2", "d4"]);
          for (const id of tabs.slice(1)) {
            await press(tab, `document.querySelector('.pin-tabs .ftab[data-tab="${id}"] .ftab-b')`);
            await until(tab, `tab ${id}`, `location.hash.startsWith("#task=${id}") && document.querySelector('.pin-tabs .ftab.on[data-tab="${id}"]')`);
          }
          await press(tab, toAll);
          await until(tab, "All tasks", isAll);
        }
        // And from All tasks to the conversation.
        await press(tab, w >= 1000 ? `[...document.querySelectorAll(".top .crumb")].find((e) => e.offsetWidth)` : `document.querySelector(".top .back")`);
        await until(tab, "the conversation", `location.hash === "" || location.hash === "#"`);
      });
    }, 60_000);
});
