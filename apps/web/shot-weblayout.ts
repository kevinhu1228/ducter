// D929 on the web, from the real client: an opened task's composer row (at work: attach, the chip,
// the meter, Stop and Send; at rest: the hints too) at 320, 390, 800, 1000 and 1400, and an Auto's
// card on Tasks with a rule handed as its end, zh and en, light and dark, at 2x, with 2x crops of
// the row. `bun apps/web/shot-weblayout.ts before|after` into .shots/weblayout/<phase>/.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withChrome, type Tab } from "./test/chrome-probe.ts";

const phase = process.argv[2] ?? "after";
const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "weblayout", phase);
mkdirSync(OUT, { recursive: true });
const WIDTHS = [320, 390, 800, 1000, 1400];
let visits = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function startDemo(script: string, env: Record<string, string>, lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `weblayout-${lang}-`));
  const proc = spawn("bun", [script], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_MEM: "none", ...env }, stdio: ["ignore", "ignore", "ignore"] });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error(`${script} ${lang} did not start`);
}

async function png(tab: Tab, name: string, clip?: { x: number; y: number; width: number; height: number }) {
  const r = await tab.send("Page.captureScreenshot", { format: "png", fromSurface: true, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  writeFileSync(join(OUT, name), Buffer.from(r.data, "base64"));
}

async function view(tab: Tab, w: number, dark: boolean, lang: string, url: string, ready: string) {
  await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await tab.open(`${url.split("#")[0]}?n=${++visits}`, "1 === 1");
  await tab.probe(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
  await tab.open(url.replace("/app#", `/app?n=${++visits}#`), ready);
  await sleep(500);
}

const rect = (sel: string, pad = 8) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.max(0, r.left - ${pad}), y: Math.max(0, r.top - ${pad}), width: Math.min(innerWidth, r.width + ${2 * pad}), height: r.height + ${2 * pad} }; })()`;

const only = process.env.WL_ONLY ?? "";
for (const lang of ["zh", "en"] as const) {
  const port = 7930 + (lang === "zh" ? 0 : 1);
  if (only !== "auto") {
    const demo = await startDemo("apps/web/demo.ts", { DEMO_LAYOUT: "1" }, lang, port);
    try {
      await withChrome(async (tab) => {
        for (const dark of [false, true]) {
          for (const w of WIDTHS) {
            const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
            for (const id of ["t_wl_work", "t_wl_idle"]) {
              await view(tab, w, dark, lang, `http://127.0.0.1:${port}/app#task=${id}`, `!!document.querySelector(".composer.tiered .send")`);
              if (id === "t_wl_work") await png(tab, `${tag}-work.png`);
              const clip = await tab.probe(rect(".composer.tiered"));
              if (clip) await png(tab, `${tag}-${id === "t_wl_work" ? "work" : "idle"}-row.png`, clip);
            }
          }
        }
      });
    } finally {
      demo.kill();
    }
  }
  const keeps = await startDemo("apps/web/demo-keep-ends.ts", { DEMO_LONG_END: "1" }, lang, port + 10);
  try {
    await sleep(1500); // the ends are asked once the core is up
    await withChrome(async (tab) => {
      for (const dark of [false, true]) {
        for (const w of [390, 1000]) {
          await view(tab, w, dark, lang, `http://127.0.0.1:${port + 10}/app#onhand/full`, `!!document.querySelector(".kp-sheet")`);
          const clip = await tab.probe(`(() => { const s = [...document.querySelectorAll(".kp-sheet")]; if (!s.length) return null; s[0].scrollIntoView({ block: "start" }); const a = s[0].getBoundingClientRect(), b = s[s.length - 1].getBoundingClientRect(); return { x: Math.max(0, a.left - 12), y: Math.max(0, a.top - 12), width: Math.min(innerWidth, a.width + 24), height: Math.min(innerHeight - Math.max(0, a.top - 12), b.bottom - a.top + 24) }; })()`);
          await sleep(300);
          if (clip) await png(tab, `auto-${w}-${lang}-${dark ? "dark" : "light"}.png`, clip);
        }
      }
    });
  } finally {
    keeps.kill();
  }
}
console.log(`shots in ${OUT}`);
