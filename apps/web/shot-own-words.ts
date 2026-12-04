// D-PENDING (research/271 §4.1): your own words are the Go, on the web, from the real client
// (demo-own-words.ts) in headless Chrome (no window, no keystrokes on this Mac). The conversation's
// quiet lines (sending with Undo, sent, undone) first, while the last send is inside its 30 s
// window; then Done for you with the "Sent in your words" go and the whole text, sent and undone.
// 390 and 1000; zh and en; light and dark; 2x crops. Into .shots/gap2-own-words/web/
// (DUCTER_SHOTS_DIR overrides).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-own-words.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "gap2-own-words", "web");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: "zh" | "en"): Promise<{ port: number; kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), `own-words-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo-own-words.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: "0", DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  let port = 0;
  proc.stdout?.on("data", (d: Buffer) => {
    const m = /127\.0\.0\.1:(\d+)\/app/.exec(String(d));
    if (m) port = Number(m[1]);
  });
  for (let i = 0; i < 160; i++) {
    if (port) {
      try {
        if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
      } catch {
        /* starting */
      }
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

const rectOf = (conn: CdpConn, sid: string, expr: string) => evalIn(conn, `(()=>{const e=${expr};if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);

async function screenshot(conn: CdpConn, sid: string, name: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", fromSurface: true }, sid);
  writeFileSync(join(OUT, name), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}

async function crop(conn: CdpConn, sid: string, expr: string, name: string) {
  const r = await rectOf(conn, sid, expr);
  if (!r) return console.log("no crop", name);
  const pad = 12;
  const shot = await conn.send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: r.h + pad * 2, scale: 1 } }, sid);
  writeFileSync(join(OUT, "crops", name), Buffer.from(shot.data, "base64"));
  console.log("crop", name);
}

async function look(conn: CdpConn, sid: string, w: number, dark: boolean, port: number) {
  const height = w <= 500 ? 844 : 900;
  await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: height }, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
  await sleep(2200);
}

const widths = [390, 1000];
for (const lang of ["zh", "en"] as const) {
  const demo = await startDemo(lang);
  const prof = mkdtempSync(join(tmpdir(), "own-words-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
  const conn = await connectCdp(chrome.wsUrl);
  if (!conn) throw new Error("no CDP");
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  try {
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    await conn.send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` }, sid);
    await sleep(1000);
    await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
    // The conversation first: the last send is still inside its 30 s window.
    for (const w of widths)
      for (const dark of [false, true]) {
        const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
        await look(conn, sid, w, dark, demo.port);
        await evalIn(conn, `(()=>{const l=[...document.querySelectorAll(".peerline")].at(-1);l?.scrollIntoView({block:"center"});return !!l;})()`, sid);
        await sleep(300);
        await screenshot(conn, sid, `conv-${tag}.png`);
        const lines = (await evalIn(conn, `document.querySelectorAll(".peerline").length`, sid)) as number;
        for (let i = 0; i < lines; i++) await crop(conn, sid, `document.querySelectorAll(".peerline")[${i}]`, `conv-line${i + 1}-${tag}.png`);
      }
    // Done for you: the two items in the person's words, sent and undone.
    for (const w of widths)
      for (const dark of [false, true]) {
        const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
        await look(conn, sid, w, dark, demo.port);
        await evalIn(conn, `globalThis.ducterCommand?.("did")`, sid);
        await sleep(1500);
        await screenshot(conn, sid, `did-${tag}.png`);
        const items = (await evalIn(conn, `document.querySelectorAll(".pcard.did").length`, sid)) as number;
        for (let i = 0; i < items; i++) await crop(conn, sid, `document.querySelectorAll(".pcard.did")[${i}]`, `did-item${i + 1}-${tag}.png`);
      }
  } finally {
    conn.close();
    chrome.proc.kill();
    rmSync(prof, { recursive: true, force: true });
    demo.kill();
  }
}
console.log("--- own-words web shots done ---");
process.exit(0);
