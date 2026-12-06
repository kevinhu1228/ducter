// settings-mem-r2 (D-PENDING-SET2, after settings-mem-r1's shot path): the Nowledge Mem card's steps,
// the waiting sign-in step's 去注册 rhythm, the 同事的 agent tile, Overview's Mem need, and the phone's
// status bar over a scrolled Settings. Real demo cores (scripted nmem, never the real Mem, never port
// 7777 or ~/.ducter), headless Chrome at 320, 390, 1000 and 1400, zh and en, light and dark.
//   SHOT_TAG=before bun apps/web/shot-settings-mem-r2.ts
//   SHOT_TAG=after SHOT_ONLY=sign_in,scrolled bun apps/web/shot-settings-mem-r2.ts
// Writes .shots/settings-mem-r2/<SHOT_TAG>/web/<state>-<w>-<lang>-<theme>.png (DUCTER_SHOTS_DIR overrides).
// "scrolled" is the phone only: an iPhone's 47 safe area and its clock drawn over the page (the shot's
// own overlay, not the app's), the Memory pane scrolled 220 down, the viewport not grown.
// Every grown shot also writes 2x crops of the changed spots to <tag>/web/crops/ (the Nowledge Mem card's
// steps, the rules group); SHOT_CROPS_ONLY=1 writes only those.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.env.SHOT_TAG ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-mem-r2", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface State {
  name: string;
  script: string;
  env: Record<string, string>;
  pane: "memory" | "peers" | "";
  /** The phone only, in the iPhone's safe area, scrolled (the status bar over the page). */
  phone?: boolean;
  /** Run in the page before the shot (a tap that opens a state). */
  tap?: string;
}
const STATES: State[] = [
  { name: "fresh", script: "demo-memory.ts", env: { DEMO_MEM: "fresh" }, pane: "memory" },
  { name: "installing", script: "demo-memory.ts", env: { DEMO_MEM: "fresh" }, pane: "memory", tap: `[...document.querySelectorAll(".mem-setup button")].find(b=>/安装|Install/.test(b.textContent||""))?.click()` },
  { name: "sign_in", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, pane: "memory" },
  { name: "overview-sign_in", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, pane: "" },
  { name: "on", script: "demo-memory.ts", env: { DEMO_MEM: "on" }, pane: "memory" },
  { name: "bridge-one", script: "demo-mem-bridge.ts", env: { DEMO_STAGE: "boxes" }, pane: "peers" },
  { name: "bridge-signin", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, pane: "peers" },
  { name: "scrolled", script: "demo-memory.ts", env: { DEMO_MEM: "on" }, pane: "memory", phone: true },
];
const ONLY = process.env.SHOT_ONLY?.split(",");
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const WIDTHS = (process.env.SHOT_WIDTHS ?? "320,390,1000,1400").split(",").map(Number);
/** The shot's own iPhone status bar: the clock and the island in ink, nothing behind them, so what passes
 *  under it shows (the app's backdrop is what's checked). Never part of the app. */
const STATUS_BAR = `(()=>{const s=document.createElement("style");s.textContent=":root{--safe-top:47px!important}";document.head.appendChild(s);const b=document.createElement("div");b.style.cssText="position:fixed;top:0;left:0;right:0;height:47px;z-index:99999;pointer-events:none;display:flex;align-items:center;justify-content:space-between;padding:6px 30px 0;font:600 17px -apple-system,system-ui;color:"+getComputedStyle(document.body).color;b.innerHTML='<span>9:41</span><span style="width:120px;height:34px;border-radius:20px;background:#000"></span><span>100%</span>';document.body.appendChild(b)})()`;
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");

async function startDemo(s: State, lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `mem-r2-${s.name}-`));
  const proc = spawn("bun", [`apps/web/${s.script}`], { cwd: ROOT, env: { ...process.env, ...s.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  proc.stderr?.on("data", (d: Buffer) => process.env.SHOT_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return () => proc.kill("SIGKILL");
    } catch {
      /* starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${s.name} did not start`);
}

const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function shotState(conn: CdpConn, s: State, lang: string, port: number) {
  for (const theme of THEMES)
    for (const w of WIDTHS) {
      if (s.phone && w > 500) continue;
      const created = await conn.send("Target.createTarget", { url: "about:blank" });
      const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
      await conn.send("Page.enable", {}, sid);
      await conn.send("Runtime.enable", {}, sid);
      const h0 = w <= 500 ? (s.phone && w <= 320 ? 568 : 844) : 900;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h0, deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
      await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})}catch{}` }, sid);
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#settings${s.pane ? `=${s.pane}` : ""}` }, sid);
      await sleep(3200);
      if (s.tap) {
        await evalIn(conn, s.tap, sid);
        await sleep(1500);
      }
      if (s.phone) {
        await evalIn(conn, STATUS_BAR, sid);
        await sleep(300);
        await evalIn(conn, `document.querySelector(".settings-sheet > .sheet")?.scrollBy(0, 220)`, sid);
        await sleep(500);
        const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
        writeFileSync(join(OUT, `${s.name}-${w}-${lang}-${theme}.png`), Buffer.from(png.data, "base64"));
        console.log("shot", `${s.name}-${w}-${lang}-${theme}`);
        await conn.send("Target.closeTarget", { targetId: created.targetId });
        continue;
      }
      // Grow the viewport to the pane's whole height, so one picture holds every row.
      const h = (await evalIn(conn, `(()=>{let m=innerHeight;for(const e of document.querySelectorAll("*")){if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY.match(/auto|scroll/)){m=Math.max(m,e.scrollHeight+(innerHeight-e.clientHeight))}}return m})()`, sid)) as number;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(2000, Math.max(h0, h + 24)), deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await sleep(700);
      const name = `${s.name}-${w}-${lang}-${theme}`;
      // The changed spots at 2x: the Nowledge Mem card's steps, and the rules group (who may ask what).
      for (const [spot, sel] of [
        ["steps", `document.querySelector(".mem-setup")`],
        ["rules", `[...document.querySelectorAll("section.mem-sec")].find(x=>x.querySelector(".mem-coins") && /谁能|Who may/.test(x.querySelector("h3")?.textContent||""))`],
      ] as const) {
        const r = (await evalIn(conn, `(()=>{const e=${sel};if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()`, sid)) as { x: number; y: number; width: number; height: number } | null;
        if (!r || r.height < 10) continue;
        const pad = 12;
        const clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.min(w, r.width + 2 * pad), height: r.height + 2 * pad, scale: 1 };
        const c = await conn.send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true }, sid);
        mkdirSync(join(OUT, "crops"), { recursive: true });
        writeFileSync(join(OUT, "crops", `${name}-${spot}.png`), Buffer.from(c.data, "base64"));
      }
      if (process.env.SHOT_CROPS_ONLY) {
        await conn.send("Target.closeTarget", { targetId: created.targetId });
        continue;
      }
      const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      const sideways = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, sid);
      console.log("shot", name, h > 2000 ? `(cut at 2000 of ${h})` : "", sideways ? "SIDEWAYS" : "");
      if (process.env.SHOT_TEXT && theme === "light") writeFileSync(join(OUT, `${name}.txt`), String(await evalIn(conn, `document.querySelector(".set-pane,.settings-pane,main")?.innerText||document.body.innerText`, sid)));
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "mem-r2-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
let port = 7960;
try {
  for (const s of STATES) {
    if (ONLY && !ONLY.includes(s.name)) continue;
    for (const lang of LANGS) {
      port++;
      const stop = await startDemo(s, lang, port);
      try {
        await shotState(conn, s, lang, port);
      } finally {
        stop();
      }
    }
  }
} finally {
  try {
    await conn.send("Browser.close");
  } catch {}
  try {
    chrome.proc?.kill();
  } catch {}
}
