// The Mem walk (mem-polish-1207): every place a person meets Nowledge Mem on the web and phone client,
// from real demo cores (scripted nmem, never the real Mem, never port 7777 or ~/.ducter), in headless
// Chrome at 390 and 1400, zh and en, light and dark, 2x. Settings › 记忆 in each Mem state, Agent
// messaging's sign-in, and the conversation: the 想起了 line with D822's offer, its card, and 改.
//   bun run build:web && SHOT_TAG=before bun apps/web/shot-mem-polish.ts
//   SHOT_TAG=after SHOT_ONLY=fresh,sign_in bun apps/web/shot-mem-polish.ts
// Writes .shots/mem-polish-1207/<SHOT_TAG>/web/<state>-<w>-<lang>-<theme>.png (DUCTER_SHOTS_DIR overrides);
// SHOT_TEXT=1 also writes the light shot's text, for reading the words at every state.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.env.SHOT_TAG ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), process.env.SHOT_TOPIC ?? "mem-polish-1207", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface State {
  name: string;
  script: string;
  env: Record<string, string>;
  /** The page's hash path after /app (empty for the conversation). */
  hash: string;
  /** Run in the page before the shot (a tap that opens a state). */
  tap?: string;
  /** Shoot the viewport only (the conversation), not the pane grown whole. */
  view?: boolean;
}
const openRecall = `(() => { const bs=[...document.querySelectorAll(".recall-line")].filter((b)=>!/mem-list-line/.test(b.className)&&/想起了|Remembered/.test(b.textContent||"")); const b=bs[bs.length-1]; if(!b) return false; b.scrollIntoView({block:"center"}); b.click(); return true; })()`;
const STATES: State[] = [
  { name: "fresh", script: "demo-memory.ts", env: { DEMO_MEM: "fresh" }, hash: "#settings=memory" },
  { name: "sign_in", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, hash: "#settings=memory" },
  { name: "old", script: "demo-memory.ts", env: { DEMO_MEM: "old" }, hash: "#settings=memory" },
  { name: "on", script: "demo-memory.ts", env: { DEMO_MEM: "on" }, hash: "#settings=memory" },
  { name: "empty", script: "demo-memory.ts", env: { DEMO_MEM: "empty" }, hash: "#settings=memory" },
  { name: "newer", script: "demo-memory.ts", env: { DEMO_MEM: "newer", DEMO_HEALTH: "update" }, hash: "#settings=memory" },
  { name: "signed_out", script: "demo-memory.ts", env: { DEMO_MEM: "on", DEMO_HEALTH: "signed_out" }, hash: "#settings=memory" },
  { name: "unreachable", script: "demo-memory.ts", env: { DEMO_MEM: "on", DEMO_HEALTH: "unreachable" }, hash: "#settings=memory" },
  { name: "off", script: "demo-memory.ts", env: { DEMO_MEM: "off" }, hash: "#settings=memory" },
  // An agent's plugin update under Mem's group while the setup's numbered steps show (opened, or not done yet).
  { name: "plugin-steps", script: "demo-memory.ts", env: { DEMO_MEM: "newer", DEMO_HEALTH: "update" }, hash: "#settings=memory", tap: `(() => { const b=[...document.querySelectorAll(".mem-setup .chat-head .btn")].find((x)=>/每一步|Steps/.test(x.textContent||"")); b?.click(); return !!b; })()` },
  { name: "plugin-signin", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in", DEMO_HEALTH: "update" }, hash: "#settings=memory" },
  { name: "bridge-signin", script: "demo-memory.ts", env: { DEMO_MEM: "sign_in" }, hash: "#settings=peers" },
  { name: "conv-offer", script: "demo.ts", env: { DEMO_RECALL: "1", DEMO_MEM: "cloud", DEMO_MEMTALK: "offer" }, hash: "", view: true, tap: `(() => { const o=document.querySelector(".memtalk-offer")||[...document.querySelectorAll(".recall-line")].pop(); o?.scrollIntoView({block:"center"}); return !!o; })()` },
  { name: "conv-card", script: "demo.ts", env: { DEMO_RECALL: "1", DEMO_MEM: "cloud" }, hash: "", view: true, tap: openRecall },
  { name: "conv-local-card", script: "demo.ts", env: { DEMO_RECALL: "1", DEMO_MEM: "local" }, hash: "", view: true, tap: openRecall },
  { name: "conv-signin", script: "demo.ts", env: { DEMO_MEM: "signin" }, hash: "", view: true },
  { name: "conv-install", script: "demo.ts", env: { DEMO_MEM: "install" }, hash: "", view: true },
];
const ONLY = process.env.SHOT_ONLY?.split(",");
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const WIDTHS = (process.env.SHOT_WIDTHS ?? "390,1400").split(",").map(Number);
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");

async function startDemo(s: State, lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `mem-polish-${s.name}-`));
  const proc = spawn("bun", [`apps/web/${s.script}`], { cwd: ROOT, env: { ...process.env, ...s.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  proc.stderr?.on("data", (d: Buffer) => process.env.SHOT_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 150; i++) {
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
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app${s.hash}` }, sid);
      await sleep(3400);
      if (s.tap) {
        await evalIn(conn, s.tap, sid);
        await sleep(1500);
      }
      let h = h0;
      if (!s.view) {
        // Grow the viewport to the pane's whole height, so one picture holds every row.
        h = (await evalIn(conn, `(()=>{let m=innerHeight;for(const e of document.querySelectorAll("*")){if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY.match(/auto|scroll/)){m=Math.max(m,e.scrollHeight+(innerHeight-e.clientHeight))}}return m})()`, sid)) as number;
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(2000, Math.max(h0, h + 24)), deviceScaleFactor: 2, mobile: w <= 500 }, sid);
        await sleep(700);
      }
      const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      const name = `${s.name}-${w}-${lang}-${theme}`;
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      const sideways = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, sid);
      console.log("shot", name, h > 2000 ? `(cut at 2000 of ${h})` : "", sideways ? "SIDEWAYS" : "");
      if (process.env.SHOT_TEXT && theme === "light" && w > 500) writeFileSync(join(OUT, `${name}.txt`), String(await evalIn(conn, s.view ? `(document.querySelector(".recall-sheet")?.innerText||"")+"\\n----\\n"+document.body.innerText.slice(-2500)` : `document.querySelector(".set-pane,.settings-pane,main")?.innerText||document.body.innerText`, sid)));
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "mem-polish-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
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
