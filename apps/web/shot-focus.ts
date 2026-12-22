// D1092: 专注 / Focus from the real client against demo-sidebar.ts (DEMO_STATE=focus): the desk at 1600,
// 1400, 1100, 1000, and a phone at 390 and 320, zh and en, light and dark, at 2x; then the states: the
// first pin on the overview, a tab's menu, a tab carried in frames, taken out with Undo, a dropped task.
//   bun apps/web/shot-focus.ts   → .shots/focus/ (FOCUS_ONLY=wide|phone|states)
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withChrome, type Tab } from "./test/chrome-probe.ts";

const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(import.meta.dir, "..", "..", ".shots"), "focus");
mkdirSync(OUT, { recursive: true });
const only = process.env.FOCUS_ONLY ?? "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let visits = 0;

async function startDemo(lang: "zh" | "en", port: number) {
  const proc = spawn("bun", [join(import.meta.dir, "demo-sidebar.ts")], { env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: mkdtempSync(join(tmpdir(), `focus-${lang}-`)), DEMO_LANG: lang, DEMO_MEM: "none", DEMO_STATE: "focus" }, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return () => proc.kill("SIGKILL");
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}
const png = async (tab: Tab, name: string, clip?: { x: number; y: number; width: number; height: number }) => {
  const r = await tab.send("Page.captureScreenshot", { format: "png", fromSurface: true, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(r.data, "base64"));
};
async function view(tab: Tab, w: number, dark: boolean, lang: string, url: string, ready: string, keep: Record<string, string> = {}) {
  await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 940, deviceScaleFactor: 2, mobile: w < 500 });
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
  await tab.open(`${url.split("#")[0]}?n=${++visits}`, "1 === 1");
  await tab.probe(`(() => { for (const k of ["ducter.focus.v1", "ducter.focus.tip", "ducter.onhand.mode"]) localStorage.removeItem(k); const s = ${JSON.stringify({ "ducter.lang": lang, "ducter.sidebar.tip": "1", "ducter.onhand.mode": "focus", "ducter.focus.tip": "1", ...keep })}; for (const k in s) s[k] ? localStorage.setItem(k, s[k]) : localStorage.removeItem(k); return 1; })()`);
  await tab.open(url.replace("/app#", `/app?n=${++visits}#`), ready);
  await sleep(900);
}
const TABS = `document.querySelectorAll(".ftab").length > 0`;

for (const lang of (process.env.FOCUS_LANG ? [process.env.FOCUS_LANG] : ["zh", "en"]) as ("zh" | "en")[]) {
  const port = Number(process.env.FOCUS_PORT ?? 7980) + (lang === "zh" ? 0 : 1);
  const stop = await startDemo(lang, port);
  const u = (h: string) => `http://127.0.0.1:${port}/app#${h}`;
  try {
    await withChrome(async (tab) => {
      for (const dark of [false, true]) {
        const d = dark ? "dark" : "light";
        if (!only || only === "wide") for (const w of [1600, 1400, 1100, 1000]) await view(tab, w, dark, lang, u("task=t1/full"), TABS), await png(tab, `${w}-${lang}-${d}`);
        if (!only || only === "phone") for (const w of [390, 320, 768]) await view(tab, w, dark, lang, u("task=t2"), TABS), await png(tab, `${w}-${lang}-${d}`);
      }
      if (only && only !== "states") return;
      // A phone tab's ⋯, and every tab pressed: its task comes to the front, no page error.
      await view(tab, 390, false, lang, u("task=t2"), TABS);
      await tab.probe(`(document.querySelector(".ftab.on .more-btn").click(), 1)`);
      await sleep(300);
      await png(tab, `state-phone-menu-${lang}`);
      await view(tab, 1400, false, lang, u("onhand/full"), `!!document.querySelector(".sb-row")`, { "ducter.onhand.mode": "overview", "ducter.focus.tip": "" });
      await png(tab, `state-first-${lang}`);
      await view(tab, 1600, false, lang, u("task=f1/full"), TABS);
      await png(tab, `state-solo-${lang}`);
      await view(tab, 1400, false, lang, u("task=x1/full"), `!!document.querySelector(".dropped-bar")`);
      await png(tab, `state-dropped-${lang}`);
      await view(tab, 1600, false, lang, u("task=t1/full"), TABS);
      await tab.probe(`(document.querySelector(".ftab.on .more-btn").click(), 1)`);
      await sleep(400);
      await png(tab, `state-menu-${lang}`, { x: 280, y: 0, width: 700, height: 600 });
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await sleep(200);
      // The cover's tab carried from the first column to the second.
      const at = (sel: string) => tab.probe(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      const ev = (type: string, x: number, y: number) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
      const a = await at('.ftab[data-tab="t4"] .ftab-b');
      const b = await at('.ftab[data-tab="t2"] .ftab-b');
      await ev("mousePressed", a.x, a.y);
      for (let i = 1; i <= 6; i++) {
        await ev("mouseMoved", a.x + ((b.x + 50 - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6);
        await sleep(60);
        if (i === 3 || i === 6) await png(tab, `state-drag-${lang}-${i}`, { x: 280, y: 0, width: 1320, height: 300 });
      }
      await ev("mouseReleased", b.x + 50, b.y);
      await sleep(600);
      await png(tab, `state-dropped-tab-${lang}`);
      await tab.probe(`(() => { document.querySelector(".ftab.focus.on .more-btn").click(); return 1; })()`);
      await sleep(300);
      await tab.probe(`(() => { const m = [...document.querySelectorAll("[role=menuitem]")].find((x) => /移出分组|Remove from group/.test(x.textContent)); m.click(); return 1; })()`);
      await sleep(700);
      await png(tab, `state-out-${lang}`);
    });
  } finally {
    stop();
  }
}
console.log(`shots in ${OUT}`);
