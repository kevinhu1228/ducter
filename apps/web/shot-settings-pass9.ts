// Settings pass 9 (D-PENDING-S9): D857's four leftovers (Import's head with no app, 了解 Nowledge Mem
// at 320, More's stops, the colleague switches) and the panes the coverage map lists as least walked:
// a computer's card in Your devices, Passwords & cards' add and edit forms with their errors, and a
// partner's edit, from demo cores (stub runners and fakes: never the network, a real account or agent
// sign-in, never port 7777 or ~/.ducter), in headless Chrome, zh and en, light and dark, 2x.
//   SHOT_TAG=before bun apps/web/shot-settings-pass9.ts
//   SHOT_TAG=after SHOT_ONLY=af-card-bad bun apps/web/shot-settings-pass9.ts
// Writes .shots/settings-pass9/<SHOT_TAG>/web/<state>-<w>-<lang>-<theme>.png (DUCTER_SHOTS_DIR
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
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-pass9", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface State {
  name: string;
  script: string;
  env: Record<string, string>;
  pane: string;
  /** Run in the page before the shot (a tap that opens a state). */
  tap?: string | string[];
}
const REAL = { DEMO_AUTOUPDATE: "0", DEMO_PARTNERS: "1", DEMO_USAGE: "1" };
const typeFind = (q: string) => `(()=>{const i=document.querySelector(".set-find input")||document.querySelector("input#set-find")||document.querySelector(".set-find");const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;s.call(i,${JSON.stringify(q)});i.dispatchEvent(new Event("input",{bubbles:true}))})()`;
const press = (re: string) => `(()=>{const b=[...document.querySelectorAll("button")].find(b=>${re}.test(b.textContent.trim()));b&&b.click()})()`;
const ALL = [320, 390, 1000, 1400];
const setVal = (sel: string, v: string) => `(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return;const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;s.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event("input",{bubbles:true}))})()`;
const clickNth = (sel: string, n: number) => `(()=>{const b=document.querySelectorAll(${JSON.stringify(sel)})[${n}];b&&b.click()})()`;
/** Taps run one after another (the page's CSP refuses eval). */
const seq = (...xs: string[]) => xs;
const STATES: (State & { widths?: number[] })[] = [
  // D857's leftovers
  { name: "import-empty", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "import", widths: [320, 1000] },
  { name: "memory-first", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "memory", widths: [320, 390] },
  { name: "partner-more", script: "demo-settings-real.ts", env: REAL, pane: "partner", tap: press("/^(更多|More)$/"), widths: [390, 1000] },
  { name: "partner-more-first", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "partner", tap: press("/^(更多|More)$/"), widths: [390, 1000] },
  // The least walked: a computer's card (Your devices)
  { name: "dev-home", script: "demo-settings-real.ts", env: REAL, pane: "devices", tap: clickNth(".plist .li-row", 0), widths: ALL },
  { name: "dev-worker", script: "demo-settings-real.ts", env: REAL, pane: "devices", tap: clickNth(".plist .li-row", 1), widths: [320, 1000] },
  { name: "dev-first", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "devices", tap: clickNth(".plist .li-row", 0), widths: [320, 1000] },
  // Passwords & cards' forms
  { name: "af-list", script: "demo-settings-real.ts", env: REAL, pane: "autofill", widths: [320, 1000] },
  { name: "af-first", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "autofill", widths: [320, 1000] },
  { name: "af-signin-new", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: press("/^(添加登录信息|Add a sign-in)/"), widths: ALL },
  { name: "af-signin-edit", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: clickNth("button.set-row", 0), widths: [320, 1000] },
  { name: "af-card-edit", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: `(()=>{const b=[...document.querySelectorAll("button.set-row")].find(b=>/0002/.test(b.textContent));b&&b.click()})()`, widths: [320, 1000] },
  { name: "af-card-new", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: press("/^(添加银行卡|Add a card)/"), widths: [320, 1000] },
  { name: "af-card-bad", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: seq(press("/^(添加银行卡|Add a card)/"), setVal("#af-num", "4242 4242 4242 4241"), setVal("#af-exp", "13/21"), setVal("#af-name", "Wey Gu"), press("/^(保存|Save)$/")), widths: [320, 1000] },
  { name: "af-card-expired", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: seq(press("/^(添加银行卡|Add a card)/"), setVal("#af-num", "4242 4242 4242 4242"), setVal("#af-exp", "08/24"), setVal("#af-name", "Wey Gu"), press("/^(保存|Save)$/")), widths: [320, 1000] },
  { name: "af-signin-missing", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: seq(press("/^(添加登录信息|Add a sign-in)/"), setVal("#af-site", "github.com"), press("/^(保存|Save)$/")), widths: [320, 1000] },
  { name: "af-details", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: `(()=>{const b=[...document.querySelectorAll("button.set-row")].find(b=>/Wey Gu/.test(b.textContent)&&!b.getAttribute("aria-label"));b&&b.click()})()`, widths: [320, 1000] },
  { name: "af-key-bad", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: seq(press("/^(添加密钥|Add a key)/"), setVal("#af-key-name", "DigitalOcean"), setVal("#af-key-env", "PATH"), setVal("#af-key-value", "dop_v1_notakey"), press("/^(保存|Save)$/")), widths: [320, 1000] },
  { name: "af-proxy-bad", script: "demo-settings-real.ts", env: REAL, pane: "autofill", tap: seq(press("/^(添加代理密码|Add an exit password|Add a proxy password)/"), setVal("#af-proxy-address", "proxy.example.com:8080"), setVal("#af-proxy-pw", "x"), press("/^(保存|Save)$/")), widths: [320, 1000] },
  // Editing a partner
  { name: "partner-edit", script: "demo-settings-real.ts", env: REAL, pane: "partner", tap: clickNth(".partner-row .row-act, .partner-row button", 1), widths: ALL },
  { name: "partner-edit-one", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "partner", tap: clickNth(".partner-row .row-act, .partner-row button", 0), widths: [320, 1000] },
];
const CROPS = ".set-page .g-group, .set-page .set-card";
const ONLY = process.env.SHOT_ONLY?.split(",");
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const WIDTHS = process.env.SHOT_WIDTHS?.split(",").map(Number);
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");

async function startDemo(s: State, lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `set-pass9-${s.name}-`));
  const proc = spawn("bun", [`apps/web/${s.script}`], { cwd: ROOT, env: { ...process.env, ...s.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  proc.stderr?.on("data", (d: Buffer) => process.env.SHOT_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) {
        // The demo lays its data over the core after the core listens: let it finish.
        await sleep(2500);
        return () => proc.kill("SIGKILL");
      }
    } catch {
      /* starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${s.name} did not start`);
}

const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function shotState(conn: CdpConn, s: State & { widths?: number[] }, lang: string, port: number) {
  for (const theme of THEMES)
    for (const w of WIDTHS ?? s.widths ?? [390, 1000]) {
      const created = await conn.send("Target.createTarget", { url: "about:blank" });
      const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
      await conn.send("Page.enable", {}, sid);
      await conn.send("Runtime.enable", {}, sid);
      const h0 = w <= 500 ? 844 : 900;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h0, deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
      await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})}catch{}` }, sid);
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#settings${s.pane ? "=" + s.pane : ""}` }, sid);
      await sleep(3200);
      for (const tap of s.tap ? [s.tap].flat() : []) {
        await evalIn(conn, tap, sid);
        await sleep(600);
      }
      if (s.tap) await sleep(900);
      const h = (await evalIn(conn, `(()=>{let m=innerHeight;for(const e of document.querySelectorAll("*")){if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY.match(/auto|scroll/)){m=Math.max(m,e.scrollHeight+(innerHeight-e.clientHeight))}}return m})()`, sid)) as number;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(3200, Math.max(h0, h + 24)), deviceScaleFactor: 2, mobile: w <= 500 }, sid);
      await sleep(700);
      const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      const name = `${s.name}-${w}-${lang}-${theme}`;
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      // 2x crops of the rows and edges a review looks at first: each card of the pane (at most four),
      // and Notifications' quiet hours row.
      const rects = (await evalIn(conn, `[...document.querySelectorAll(${JSON.stringify(CROPS)})].slice(0,4).map(e=>{const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-12),y:Math.max(0,r.y-12+scrollY),width:Math.min(innerWidth,r.width+24),height:r.height+24}})`, sid)) as { x: number; y: number; width: number; height: number }[];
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

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "set-pass9-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
let port = Number(process.env.SHOT_PORT ?? 8160);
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
