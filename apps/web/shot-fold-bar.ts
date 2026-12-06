// The opened task's bar in a foldable's half, headless (the author's 2026-12-04 report: on a book-open
// Fold the fill at the bar's end was cut in half). For each inner screen (Galaxy Z Fold, Pixel Fold,
// Honor Magic V / vivo X Fold / OPPO Find N) with and without a hinge gap, each crowded task, zh and
// en, light and dark: where every control of the task pane's bar stands against the pane's right
// edge, a shot of the screen and a 2x crop of the bar's right end.
//   bun apps/web/shot-fold-bar.ts [tag]      → .shots/fold-bar/<tag>/ and <tag>/report.json
// Starts its own demo homes (demo-fold-bar.ts) on 7702/7703; never port 7777 or ~/.ducter.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.argv[2] ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "fold-bar", TAG);
mkdirSync(OUT, { recursive: true });
const ALL = !!process.env.FB_ALL; // every screen in both themes (else the shots' screens only)
const ONLY = process.env.FB_ONLY; // a screen name's prefix
const UA = {
  fold: "Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro Fold) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 DucterApp/0.1.173 DucterShape/foldable",
  ipad: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DucterApp/0.1.173 DucterShape/tablet",
  phone: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 DucterApp/0.1.173 DucterShape/phone",
};

// Inner screens in CSS px (portrait, open flat like a book), and the hinge gap each is drawn with;
// then the iPad's two panes and plain phones, for comparison.
type Screen = { name: string; kind: keyof typeof UA; w: number; h: number; gap?: number; shots?: boolean };
const SCREENS: Screen[] = [
  { name: "zfold-720", kind: "fold", w: 720, h: 860, gap: 0 },
  { name: "zfold-748", kind: "fold", w: 748, h: 880, gap: 0, shots: true },
  { name: "zfold-760-hinge", kind: "fold", w: 760, h: 880, gap: 20 },
  { name: "magicv-780", kind: "fold", w: 780, h: 860, gap: 0 },
  { name: "findn-820-hinge", kind: "fold", w: 820, h: 900, gap: 24 },
  { name: "pixelfold-840", kind: "fold", w: 840, h: 900, gap: 0, shots: true },
  { name: "pixelfold-880-hinge", kind: "fold", w: 880, h: 900, gap: 20 },
  { name: "xfold-900", kind: "fold", w: 900, h: 920, gap: 0 },
  { name: "ipad-1024", kind: "ipad", w: 1024, h: 1366 },
  { name: "ipad-1133", kind: "ipad", w: 1133, h: 744 },
  { name: "ipad-1180", kind: "ipad", w: 1180, h: 820 },
  { name: "ipad-1366", kind: "ipad", w: 1366, h: 1024 },
  { name: "phone-320", kind: "phone", w: 320, h: 700 },
  { name: "phone-360", kind: "phone", w: 360, h: 780 },
  { name: "phone-390", kind: "phone", w: 390, h: 844 },
  { name: "phone-430", kind: "phone", w: 430, h: 932 },
];
const ROUTES = ["", "/full"];
const TASKS = ["fbReady", "fbFail", "fbRun", "fbDraft"];

async function demo(lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "fold-bar-"));
  const proc = spawn("bun", ["apps/web/demo-fold-bar.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => (proc.kill("SIGKILL"), rmSync(dataDir, { recursive: true, force: true })) };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error("demo did not start");
}

// Every control in the task pane's bar, against the pane's own edges.
const MEASURE = `(() => {
  const bars = [...document.querySelectorAll("header.top")].filter((b) => b.getBoundingClientRect().width > 0);
  const bar = bars.at(-1);
  if (!bar) return { none: true };
  const pane = bar.parentElement.getBoundingClientRect();
  const r = bar.getBoundingClientRect();
  const of = (sel) => { const e = bar.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); if (!b.width) return null; return { l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width) }; };
  const btns = [...bar.querySelectorAll("button")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest("[role=menu], .info-pop"));
  const right = Math.round(Math.max(...btns.map((e) => e.getBoundingClientRect().right)));
  const kids = [...bar.querySelectorAll(":scope > *, :scope > .acts > *")].map((k) => { const b = k.getBoundingClientRect(); return { cls: String(k.className || k.tagName), w: Math.round(b.width), r: Math.round(b.right), txt: (k.innerText || "").replace(/\\s+/g, " ").slice(0, 30) }; }).filter((k) => k.w > 0);
  const head = document.querySelector(".task-page .head-pr");
  const hb = head && head.getBoundingClientRect();
  return { innerWidth, pane: { l: Math.round(pane.left), r: Math.round(Math.min(pane.right, innerWidth)) }, bar: { l: Math.round(r.left), r: Math.round(r.right), scroll: bar.scrollWidth, client: bar.clientWidth, h: Math.round(r.height) }, right, more: of(".task-more .more-btn"), fill: of(".fill"), back: of(".back"), chip: of(".pr-chip"), verb: of(".head-verb"), bench: of(".bench-toggle"), headRow: hb && hb.width ? { r: Math.round(hb.right), txt: head.innerText.replace(/\\s+/g, " ") } : null, kids };
})()`;

const report: unknown[] = [];
const bad: string[] = [];
const homes = { zh: await demo("zh", 7702), en: await demo("en", 7703) };
try {
  for (const s of SCREENS) {
    if (ONLY && !s.name.startsWith(ONLY)) continue;
    for (const lang of ["zh", "en"] as const)
      for (const dark of [false, true]) {
        if (dark && !s.shots && !ALL) continue;
        const half = Math.floor((s.w - (s.gap ?? 0)) / 2);
        const fold = s.gap === undefined ? null : { axis: "vertical", state: "flat", start: half, end: half + s.gap };
        const p = await openPage({ width: s.w, height: s.h, dark, phone: false });
        try {
          await p.send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 2, mobile: true, screenWidth: s.w, screenHeight: s.h });
          await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
          await p.send("Emulation.setUserAgentOverride", { userAgent: UA[s.kind], platform: s.kind === "ipad" ? "iPad" : "Linux armv8l" });
          await p.send("Page.addScriptToEvaluateOnNewDocument", { source: `${fold ? `window.ducterFold = ${JSON.stringify(fold)};` : ""} try { localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); } catch {}` });
          for (const route of ROUTES)
            for (const id of TASKS) {
              await p.send("Page.navigate", { url: `http://127.0.0.1:${homes[lang].port}/app#task=${id}${route}` });
              for (let i = 0; i < 60; i++) {
                await sleep(150);
                if (await p.eval<boolean>(`!!document.querySelector(".task-page .task-head")`)) break;
              }
              await sleep(500);
              const m = await p.eval<any>(MEASURE);
              const tag = `${s.name}${route ? "-full" : ""}-${id}-${lang}-${dark ? "dark" : "light"}`;
              // Every control of the task's bar inside its pane, the bar never scrolled, and the PR
              // (when the task has one) somewhere: the bar or the head's row.
              const outside = m.none || m.right > m.pane.r + 0.5 || m.bar.scroll > m.bar.client + 1;
              const lostPr = id !== "fbDraft" && !m.chip && !m.headRow;
              if (outside || lostPr) bad.push(`${tag}${lostPr ? " (no PR)" : ""}`);
              report.push({ tag, half: m.pane ? m.pane.r - m.pane.l : 0, ...m });
              if (s.shots || ALL) {
                await p.shot(join(OUT, `${tag}.png`));
                if (m.pane) await p.shot(join(OUT, `${tag}-edge2x.png`), { x: Math.max(0, m.pane.r - 220), y: 0, width: 220, height: 64 });
              }
            }
        } finally {
          await p.close();
        }
      }
  }
} finally {
  homes.zh.kill();
  homes.en.kill();
}
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ runs: report.length, bad: bad.length, which: bad }, null, 1));
