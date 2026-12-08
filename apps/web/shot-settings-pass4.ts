// Settings pass 4: 聊天软件 / Chat apps, 通知 / Notifications and 账号 / Accounts, every state a person
// meets, from demo cores (stub adapters and fakes: never the network, a real bot or account, never
// port 7777 or ~/.ducter), in headless Chrome at 390 and 1180, zh and en, light and dark, 2x. Each
// pane is shot whole (the viewport grown to the pane's height, capped so a 2x PNG stays under 4096).
//   SHOT_TAG=before bun apps/web/shot-settings-pass4.ts             (all states)
//   SHOT_TAG=after SHOT_ONLY=chats-empty,notify-real bun apps/web/shot-settings-pass4.ts
// Writes .shots/settings-pass4/<SHOT_TAG>/web/<state>-<w>-<lang>-<theme>.png (DUCTER_SHOTS_DIR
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
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-pass4", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface State {
  name: string;
  script: string;
  env: Record<string, string>;
  pane: "chats" | "notify" | "accounts";
  /** Run in the page before the shot (a tap that opens a state). */
  tap?: string;
}
// Press 设置 / Set up on the resting row that names this app.
const setUp = (app: string) =>
  `[...document.querySelectorAll("button")].find(b=>/^(设置|Set up)$/.test((b.textContent||"").trim())&&(b.closest("[class*=row]")?.textContent||"").includes(${JSON.stringify(app)}))?.click()`;
const press = (re: string) => `[...document.querySelectorAll("button")].find(b=>${re}.test((b.textContent||"").trim()))?.click()`;
const STATES: State[] = [
  // 聊天软件 / Chat apps
  { name: "chats-empty", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "chats" },
  { name: "chats-tg-open", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "chats", tap: setUp("Telegram") },
  { name: "chats-slack-open", script: "demo-slack-setup.ts", env: { DEMO_SLACK: "off" }, pane: "chats", tap: setUp("Slack") },
  { name: "chats-slack-code", script: "demo-slack-setup.ts", env: { DEMO_SLACK: "unlinked" }, pane: "chats", tap: press("/^(获得口令|Get a code)$/") },
  { name: "chats-slack-linked", script: "demo-slack-setup.ts", env: { DEMO_SLACK: "linked" }, pane: "chats" },
  { name: "chats-slack-reinstall", script: "demo-slack-setup.ts", env: { DEMO_SLACK: "reinstall" }, pane: "chats" },
  { name: "chats-slack-bound", script: "demo-slack-setup.ts", env: { DEMO_SLACK: "bound" }, pane: "chats" },
  { name: "chats-slack-scopes", script: "demo-slack-setup.ts", env: { DEMO_SLACK: "scopes" }, pane: "chats" },
  { name: "chats-cn-setup", script: "demo-cnchats.ts", env: { DEMO_STATE: "setup" }, pane: "chats" },
  { name: "chats-cn-linked", script: "demo-cnchats.ts", env: { DEMO_STATE: "linked" }, pane: "chats" },
  { name: "chats-bad", script: "demo-cnchats.ts", env: { DEMO_STATE: "bad" }, pane: "chats" },
  { name: "chats-real", script: "demo-settings-real.ts", env: {}, pane: "chats" },
  // 通知 / Notifications
  { name: "notify-fresh", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "notify" },
  { name: "notify-real", script: "demo-settings-real.ts", env: {}, pane: "notify" },
  // 账号 / Accounts
  { name: "accounts-empty", script: "demo-cnchats.ts", env: { DEMO_STATE: "empty" }, pane: "accounts" },
  { name: "accounts-oo", script: "demo-accounts.ts", env: { DEMO_ACCOUNTS: "first" }, pane: "accounts" },
  { name: "accounts-real", script: "demo-settings-real.ts", env: {}, pane: "accounts" },
  { name: "accounts-down", script: "demo-settings-real.ts", env: { DEMO_NEEDS: "1" }, pane: "accounts" },
  { name: "accounts-tuwa-out", script: "demo-conntrue.ts", env: {}, pane: "accounts" },
  { name: "accounts-oomol-many", script: "demo-oomol.ts", env: { DEMO_OOMOL: "many" }, pane: "accounts" },
];
const CROPS: Record<State["pane"], string> = {
  chats: "section.chat-app",
  notify: ".quiet-range, .set-card",
  accounts: ".set-page .g-group, .set-page .set-card",
};
const ONLY = process.env.SHOT_ONLY?.split(",");
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const WIDTHS = (process.env.SHOT_WIDTHS ?? "390,1180").split(",").map(Number);
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");

async function startDemo(s: State, lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `set-pass4-${s.name}-`));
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

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "set-pass4-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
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
