// settings-mem-r1: the Settings › 记忆 / Memory and › Agent 通信 / Agent messaging round (after mem-pane): every state a
// person meets, from real demo cores (scripted nmem, never the real Mem, never port 7777 or ~/.ducter),
// in headless Chrome at 320, 390, 1000 and 1400, zh and en, light and dark. Each pane is shot whole (the viewport
// grown to the pane's height, capped so a 2x PNG stays under 4096 px).
//   SHOT_TAG=before bun apps/web/shot-settings-mem-r1.ts          (all states)
//   SHOT_TAG=after SHOT_ONLY=fresh,sign_in bun apps/web/shot-settings-mem-r1.ts
// Writes .shots/settings-mem-r1/<SHOT_TAG>/web/<state>-<w>-<lang>-<theme>.png (DUCTER_SHOTS_DIR overrides).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.env.SHOT_TAG ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-mem-r1", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface State {
  name: string;
  script: string;
  env: Record<string, string>;
  pane: "memory" | "peers";
  /** Run in the page before the shot (a tap that opens a state). */
  tap?: string;
}
const STATES: State[] = [
  { name: "fresh", script: "demo-memory.ts", env: { DEMO_MEM: "fresh" }, pane: "memory" },
  { name: "installing", script: "demo-memory.ts", env: { DEMO_MEM: "fresh" }, pane: "memory", tap: `[...document.querySelectorAll(".mem-setup button")].find(b=>/安装|Install/.test(b.textContent||""))?.click()` },
  { name: "sign_in", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, pane: "memory" },
  { name: "on", script: "demo-memory.ts", env: { DEMO_MEM: "on" }, pane: "memory" },
  { name: "newer", script: "demo-memory.ts", env: { DEMO_MEM: "newer", DEMO_HEALTH: "update" }, pane: "memory" },
  { name: "asks", script: "demo-memory.ts", env: { DEMO_MEM: "on", DEMO_CHECK: "1" }, pane: "memory" },
  { name: "unreachable", script: "demo-memory.ts", env: { DEMO_MEM: "on", DEMO_HEALTH: "unreachable" }, pane: "memory" },
  { name: "refused", script: "demo-memory.ts", env: { DEMO_MEM: "refused" }, pane: "memory" },
  { name: "off", script: "demo-memory.ts", env: { DEMO_MEM: "off" }, pane: "memory" },
  { name: "bridge-none", script: "demo-memory.ts", env: { DEMO_MEM: "on" }, pane: "peers" },
  { name: "bridge-one", script: "demo-mem-bridge.ts", env: { DEMO_STAGE: "boxes" }, pane: "peers" },
  { name: "bridge-wait", script: "demo-mem-bridge.ts", env: { DEMO_STAGE: "reach" }, pane: "peers" },
  { name: "bridge-signin", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, pane: "peers" },
  { name: "closed", script: "demo-memory.ts", env: { DEMO_MEM: "closed" }, pane: "memory" },
  { name: "empty", script: "demo-memory.ts", env: { DEMO_MEM: "empty" }, pane: "memory" },
  { name: "bridge-stuck", script: "demo-memory.ts", env: { DEMO_MEM: "stuck" }, pane: "peers" },
  { name: "bridge-reach", script: "demo-mem-bridge.ts", env: { DEMO_STAGE: "reach" }, pane: "peers" },
  { name: "bridge-many", script: "demo-mem-bridge.ts", env: { DEMO_STAGE: "relay" }, pane: "peers" },
  { name: "bridge-off", script: "demo-memory.ts", env: { DEMO_MEM: "off" }, pane: "peers" },
];
const ONLY = process.env.SHOT_ONLY?.split(",");
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const WIDTHS = (process.env.SHOT_WIDTHS ?? "320,390,1000,1400").split(",").map(Number);
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");

async function startDemo(s: State, lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `mem-r1-${s.name}-`));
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
      const created = await conn.send("Target.createTarget", { url: "about:blank" });
      const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
      await conn.send("Page.enable", {}, sid);
      await conn.send("Runtime.enable", {}, sid);
      const h0 = w <= 500 ? 844 : 900;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h0, deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
      await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})}catch{}` }, sid);
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#settings=${s.pane}` }, sid);
      await sleep(3200);
      if (s.tap) {
        await evalIn(conn, s.tap, sid);
        await sleep(1500);
      }
      // Grow the viewport to the pane's whole height, so one picture holds every row.
      const h = (await evalIn(conn, `(()=>{let m=innerHeight;for(const e of document.querySelectorAll("*")){if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY.match(/auto|scroll/)){m=Math.max(m,e.scrollHeight+(innerHeight-e.clientHeight))}}return m})()`, sid)) as number;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(2000, Math.max(h0, h + 24)), deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await sleep(700);
      const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      const name = `${s.name}-${w}-${lang}-${theme}`;
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      const sideways = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, sid);
      console.log("shot", name, h > 2000 ? `(cut at 2000 of ${h})` : "", sideways ? "SIDEWAYS" : "");
      if (process.env.SHOT_TEXT && theme === "light") writeFileSync(join(OUT, `${name}.txt`), String(await evalIn(conn, `document.querySelector(".set-pane,.settings-pane,main")?.innerText||document.body.innerText`, sid)));
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "mem-r1-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
let port = 7930;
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
