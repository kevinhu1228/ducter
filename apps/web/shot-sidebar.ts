// D966 (d): the web's and the phone's sidebar from the real client against demo-sidebar.ts: Tasks
// (the board beside the sidebar; a phone's cards then the tree) and an opened task beside it, at 320,
// 390, 1000 and 1400, zh and en, light and dark, at 2x, with 2x crops of the top and the foot, and the
// states: empty, the filed line, a to-do being added, a row's menu, a drag in frames.
// `bun apps/web/shot-sidebar.ts before|after` into .shots/sidebar-web/<phase>/ (SB_ROOT: another checkout).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withChrome, type Tab } from "./test/chrome-probe.ts";

const phase = process.argv[2] ?? "after";
const ROOT = process.env.SB_ROOT ?? join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(import.meta.dir, "..", "..", ".shots"), "sidebar-web", phase);
mkdirSync(OUT, { recursive: true });
const WIDTHS = [320, 390, 1000, 1400];
const only = process.env.SB_ONLY ?? "";
let visits = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function startDemo(env: Record<string, string>, lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `sidebar-${lang}-`));
  const proc = spawn("bun", [join(import.meta.dir, "demo-sidebar.ts")], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_MEM: "none", ...env }, stdio: ["ignore", "ignore", "ignore"] });
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

async function png(tab: Tab, name: string, clip?: { x: number; y: number; width: number; height: number }) {
  const r = await tab.send("Page.captureScreenshot", { format: "png", fromSurface: true, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  writeFileSync(join(OUT, name), Buffer.from(r.data, "base64"));
}

async function view(tab: Tab, w: number, dark: boolean, lang: string, url: string, ready: string) {
  await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: w < 500 });
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
  await tab.open(`${url.split("#")[0]}?n=${++visits}`, "1 === 1");
  await tab.probe(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.sidebar.tip", "1")`);
  await tab.open(url.replace("/app#", `/app?n=${++visits}#`), ready);
  await sleep(700);
}

const rect = (sel: string, pad = 0, h?: number) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.max(0, r.left - ${pad}), y: Math.max(0, r.top - ${pad}), width: Math.min(innerWidth, r.width + ${2 * pad}), height: ${h ?? `r.height + ${2 * pad}`} }; })()`;
const READY = `!!document.querySelector(".sb, .board, .composer, .oh-head, main, .empty")`;

for (const lang of ["zh", "en"] as const) {
  const port = 7960 + (lang === "zh" ? 0 : 1);
  const demo = await startDemo({}, lang, port);
  const u = (h: string) => `http://127.0.0.1:${port}/app#${h}`;
  try {
    await withChrome(async (tab) => {
      for (const dark of [false, true]) {
        for (const w of WIDTHS) {
          const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
          await view(tab, w, dark, lang, u(w < 1000 ? "onhand" : "onhand/full"), READY);
          await png(tab, `${tag}-tasks.png`);
          if (w < 1000) {
            // The phone: scroll to the tree under the cards.
            const y = await tab.probe(`(() => { const e = document.querySelector(".sb-tree"); if (!e) return -1; e.scrollIntoView({ block: "start" }); return 1; })()`);
            await sleep(300);
            if (y > 0) await png(tab, `${tag}-tasks-tree.png`);
          }
          await view(tab, w, dark, lang, u(w < 1000 ? "task=m2" : "task=m2/full"), READY);
          await png(tab, `${tag}-task.png`);
          if (phase === "after" && w >= 1000) {
            const top = await tab.probe(rect(".sb", 0, 240));
            if (top) await png(tab, `${tag}-crop-top.png`, top);
            const foot = await tab.probe(`(() => { const e = document.querySelector(".sb"); if (!e) return null; const r = e.getBoundingClientRect(); return { x: 0, y: r.bottom - 260, width: r.width + 40, height: 260 }; })()`);
            if (foot) await png(tab, `${tag}-crop-foot.png`, foot);
          }
        }
      }
      if (phase !== "after" || only === "plain") return;
      // ---- states, at 1400 light (and dark for the menu) ----
      for (const dark of [false, true]) {
        const d = dark ? "dark" : "light";
        await view(tab, 1400, dark, lang, u("onhand/full"), `!!document.querySelector(".sb-row")`);
        const filed = await tab.probe(rect(".sb-filed", 40));
        if (filed) await png(tab, `state-filed-${lang}-${d}.png`, { ...filed, x: 0, width: 360 });
        // a row's ⋯ menu
        await tab.probe(`(() => { const b = document.querySelector('.sb-row[data-sb="task:s4"] .sb-more button') || document.querySelectorAll(".sb-more button")[2]; b && b.click(); })()`);
        await sleep(400);
        await png(tab, `state-menu-${lang}-${d}.png`, { x: 0, y: 0, width: 700, height: 900 });
        await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await sleep(200);
        // + 待办: the field open
        await tab.probe(`(() => { const b = [...document.querySelectorAll(".sb-top .btn")].find((x) => /待办|To-do/.test(x.textContent || "")); b && b.click(); })()`);
        await sleep(300);
        await tab.probe(`(() => { const i = document.querySelector(".sb-field input, .sb-field textarea"); if (!i) return; i.focus(); i.value = ${JSON.stringify(lang === "zh" ? "周五前把 Bridge 命名定下来" : "Settle Bridge's name before Friday")}; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
        await sleep(300);
        await png(tab, `state-todo-${lang}-${d}.png`, { x: 0, y: 0, width: 700, height: 900 });
      }
      // ---- a drag in frames: 「调研 agent…」 into 「Mem 发版」 ----
      await view(tab, 1400, false, lang, u("onhand/full"), `!!document.querySelector(".sb-row")`);
      const pts = await tab.probe(`(() => { const a = document.querySelector('.sb-row[data-sb="task:s7"] .sb-main'); const g = [...document.querySelectorAll(".sb-head")].find((h) => /Mem 发版|Mem release/.test(h.textContent || "")); if (!a || !g) return null; const r = a.getBoundingClientRect(), q = g.getBoundingClientRect(); return { x: r.left + 60, y: r.top + r.height / 2, tx: q.left + 80, ty: q.top + q.height / 2 }; })()`);
      if (pts) {
        const ev = (type: string, x: number, y: number) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
        await ev("mousePressed", pts.x, pts.y);
        const steps = 8;
        for (let i = 1; i <= steps; i++) {
          await ev("mouseMoved", pts.x + ((pts.tx - pts.x) * i) / steps, pts.y + ((pts.ty - pts.y) * i) / steps);
          await sleep(60);
          if (i === 2 || i === 5 || i === steps) await png(tab, `state-drag-${lang}-${i}.png`, { x: 0, y: 0, width: 700, height: 900 });
        }
        await ev("mouseReleased", pts.tx, pts.ty);
        await sleep(600);
        await png(tab, `state-drag-${lang}-dropped.png`, { x: 0, y: 0, width: 700, height: 900 });
      }
    });
  } finally {
    demo.kill();
  }
  if (only === "plain") continue;
  // ---- empty: no task yet ----
  const empty = await startDemo({ DEMO_STATE: "empty" }, lang, port + 10);
  try {
    await withChrome(async (tab) => {
      for (const w of [390, 1400]) {
        await view(tab, w, false, lang, `http://127.0.0.1:${port + 10}/app#${w < 1000 ? "onhand" : "onhand/full"}`, READY);
        await png(tab, `state-empty-${w}-${lang}.png`);
      }
    });
  } finally {
    empty.kill();
  }
}
console.log(`shots in ${OUT}`);
