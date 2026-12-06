// D-PENDING-TALKDEV: shots of a device's own setting said in the chat, in the web and phone client.
// Drives the real client (demo-talkdev.ts) in headless Chrome over CDP, at 1180 and 390, zh and en,
// light and dark, 2x: the lines from another device (each offers the tap), the person's own words
// sent from this page (it changes itself; each line says so with Undo), and Undo on the language.
// Into .shots/talk-device/web/ (DUCTER_SHOTS_DIR overrides), with 2x crops of the lines.
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-talkdev.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "talk-device", "web");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);
const H = 844;

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "talkdev-data-"));
  const proc = spawn("bun", ["apps/web/demo-talkdev.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("READY") && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => (proc.kill(), rmSync(dataDir, { recursive: true, force: true })), port };
}

async function openClient(conn: CdpConn, port: number, o: { w: number; dark: boolean; lang: string }): Promise<string> {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  const touch = o.w <= 500;
  await conn.send("Emulation.setDeviceMetricsOverride", { width: o.w, height: H, deviceScaleFactor: 2, mobile: touch, screenWidth: o.w, screenHeight: H }, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
  await sleep(1200);
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(o.lang)})`, sid);
  await conn.send("Page.reload", {}, sid);
  for (let i = 0; i < 100; i++) {
    if (await evalIn(conn, '!!document.querySelector(".set-said")', sid)) break;
    await sleep(120);
  }
  await sleep(600);
  return sid;
}

async function shoot(conn: CdpConn, sid: string, name: string) {
  await sleep(250);
  const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}
/** A 2x crop around the setting lines under the last reply, with the reply's foot above them. */
async function cropLines(conn: CdpConn, sid: string, name: string, pad = 16) {
  const r = await evalIn(conn, `(()=>{const ls=[...document.querySelectorAll(".set-said")].slice(-3);if(!ls.length)return null;const rs=ls.map(e=>e.getBoundingClientRect());const x=Math.min(...rs.map(r=>r.left)),y=Math.min(...rs.map(r=>r.top)),r2=Math.max(...rs.map(r=>r.right)),b=Math.max(...rs.map(r=>r.bottom));return{x,y,w:Math.max(r2-x,320),h:b-y};})()`, sid);
  if (!r) return console.log("no lines", name);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad - 24), width: r.w + 2 * pad, height: r.h + 2 * pad + 24, scale: 2 } }, sid);
  writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "talkdev-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const tag = (s: string) => `${s}-${w}-${lang}-${dark ? "dark" : "light"}`;
  const zh = lang === "zh";
  try {
    const sid = await openClient(conn, demo.port, { w, dark, lang });
    await shoot(conn, sid, tag("1-elsewhere"));
    await cropLines(conn, sid, tag("1-elsewhere"));
    // The person's own words, sent from this page.
    await evalIn(conn, 'document.getElementById("composer")?.focus()', sid);
    await conn.send("Input.insertText", { text: zh ? "界面换成英文，紧凑一点，回答读给我听" : "Switch the app to Chinese, make it compact, and read your replies aloud" }, sid);
    await sleep(150);
    await evalIn(conn, 'document.querySelector(".composer-wrap .send")?.click()', sid);
    for (let i = 0; i < 60; i++) {
      if ((await evalIn(conn, 'document.querySelectorAll(".set-said").length', sid)) >= 5) break;
      await sleep(120);
    }
    await sleep(500);
    await evalIn(conn, 'document.activeElement?.blur(); document.querySelector("main.scroll").scrollTop=1e6', sid);
    await shoot(conn, sid, tag("2-own"));
    await cropLines(conn, sid, tag("2-own"));
    const state = await evalIn(conn, '({lang: localStorage.getItem("ducter.lang"), density: localStorage.getItem("ducter.density"), readback: localStorage.getItem("ducter.voice.readback"), html: document.documentElement.dataset.density ?? ""})', sid);
    console.log("after", JSON.stringify(state));
    // Undo on the language line.
    await evalIn(conn, '[...document.querySelectorAll(".set-said")].slice(-3)[0]?.querySelector("button.qlink")?.click()', sid);
    await sleep(500);
    await shoot(conn, sid, tag("3-back"));
    await cropLines(conn, sid, tag("3-back"));
    console.log("undone", await evalIn(conn, 'localStorage.getItem("ducter.lang")', sid));
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

const only = process.env.ONLY?.split(",");
let port = 7861;
for (const w of [1180, 390])
  for (const lang of ["zh", "en"])
    for (const dark of [false, true]) {
      if (only && !only.includes(`${w}-${lang}-${dark ? "dark" : "light"}`)) continue;
      await runOne(lang, dark, w, port++);
    }
process.exit(0);
