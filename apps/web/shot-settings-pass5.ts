// Settings pass 5: 伙伴 / Partner, 密码和卡 / Passwords & cards, 待办来源 / To-do sources and 导入 /
// Import, every state a person meets, from demo cores (stub runners and fakes: never the network, a real
// account or agent sign-in, never port 7777 or ~/.ducter), in headless Chrome at 390 and 1000, zh and
// en, light and dark, 2x. Each pane is shot whole (the viewport grown to the pane's height, capped so a
// 2x PNG stays under 4096).
//   SHOT_TAG=before bun apps/web/shot-settings-pass5.ts             (all states)
//   SHOT_TAG=after SHOT_ONLY=partner-fresh,todos-real bun apps/web/shot-settings-pass5.ts
// Writes .shots/settings-pass5/<SHOT_TAG>/web/<state>-<w>-<lang>-<theme>.png (DUCTER_SHOTS_DIR
// overrides the .shots folder). SHOT_LANGS, SHOT_WIDTHS, SHOT_THEMES narrow it; SHOT_TEXT=1 also
// writes each light shot's text.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.env.SHOT_TAG ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-pass5", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface State {
  name: string;
  script: string;
  env: Record<string, string>;
  pane: "partner" | "autofill" | "todos" | "import";
  /** Run in the page before the shot (a tap that opens a state). */
  tap?: string;
}
const press = (re: string) => `[...document.querySelectorAll("button")].find(b=>${re}.test((b.textContent||"").trim()))?.click()`;
const REAL = { DEMO_AUTOUPDATE: "0", DEMO_PARTNERS: "1", DEMO_USAGE: "1" };
const STATES: State[] = [
  // 伙伴 / Partner
  { name: "partner-fresh", script: "demo-first.ts", env: { DEMO_STAGE: "nobrain" }, pane: "partner" },
  { name: "partner-first", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "partner" },
  { name: "partner-real", script: "demo-settings-real.ts", env: REAL, pane: "partner" },
  { name: "partner-more", script: "demo-settings-real.ts", env: REAL, pane: "partner", tap: press("/^(更多|More)$/") },
  // 密码和卡 / Passwords & cards
  { name: "autofill-empty", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "autofill" },
  { name: "autofill-real", script: "demo-settings-real.ts", env: REAL, pane: "autofill" },
  // 待办来源 / To-do sources
  { name: "todos-empty", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "todos" },
  { name: "todos-nogh", script: "demo-todos.ts", env: { DEMO_GH: "missing", DEMO_ADD: "0" }, pane: "todos" },
  { name: "todos-demo", script: "demo-todos.ts", env: {}, pane: "todos" },
  { name: "todos-real", script: "demo-settings-real.ts", env: REAL, pane: "todos" },
  // 导入 / Import
  { name: "import-empty", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "import" },
  { name: "import-real", script: "demo-settings-real.ts", env: REAL, pane: "import" },
  { name: "import-done", script: "demo-import.ts", env: {}, pane: "import" },
];
const CROPS: Record<State["pane"], string> = {
  partner: ".set-page .g-group, .set-page .set-card",
  autofill: ".set-page .g-group, .set-page .set-card",
  todos: ".set-page .g-group, .set-page .set-card",
  import: ".set-page .g-group, .set-page .set-card",
};
const ONLY = process.env.SHOT_ONLY?.split(",");
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const WIDTHS = (process.env.SHOT_WIDTHS ?? "390,1000").split(",").map(Number);
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");

async function startDemo(s: State, lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `set-pass5-${s.name}-`));
  const proc = spawn("bun", [`apps/web/${s.script}`], { cwd: ROOT, env: { ...process.env, ...s.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  proc.stderr?.on("data", (d: Buffer) => process.env.SHOT_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 200; i++) {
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
      const h = (await evalIn(conn, `(()=>{let m=innerHeight;for(const e of document.querySelectorAll("*")){if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY.match(/auto|scroll/)){m=Math.max(m,e.scrollHeight+(innerHeight-e.clientHeight))}}return m})()`, sid)) as number;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(2000, Math.max(h0, h + 24)), deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await sleep(700);
      const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      const name = `${s.name}-${w}-${lang}-${theme}`;
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      // 2x crops of the rows and edges a review looks at first: each card of the pane (at most four),
      // and Notifications' quiet hours row.
      const rects = (await evalIn(conn, `[...document.querySelectorAll(${JSON.stringify(CROPS[s.pane])})].slice(0,4).map(e=>{const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-12),y:Math.max(0,r.y-12+scrollY),width:Math.min(innerWidth,r.width+24),height:r.height+24}})`, sid)) as { x: number; y: number; width: number; height: number }[];
      for (const [i, r] of (rects ?? []).entries()) {
        const crop = await conn.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } }, sid);
        writeFileSync(join(OUT, `${name}-crop${i + 1}@2x.png`), Buffer.from(crop.data, "base64"));
      }
      const sideways = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, sid);
      console.log("shot", name, h > 2000 ? `(cut at 2000 of ${h})` : "", sideways ? "SIDEWAYS" : "");
      if (process.env.SHOT_TEXT && theme === "light") writeFileSync(join(OUT, `${name}.txt`), String(await evalIn(conn, `document.querySelector(".set-page")?.innerText||document.body.innerText`, sid)));
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "set-pass5-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
let port = 7860;
try {
  for (const s of STATES) {
    if (ONLY && !ONLY.includes(s.name)) continue;
    for (const lang of LANGS) {
      port++;
      const stop = await startDemo(s, lang, port);
      try {
        await shotState(conn, s, lang, port);
      } catch (e) {
        console.log("FAILED", s.name, lang, String(e));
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
