// D-PENDING-NEEDSYOU: 待你处理 on the web and phone, from the demo core in demo-keep-ends.ts (stub runner,
// never the network, port 7777 or ~/.ducter), in headless Chrome over CDP with an emulated viewport
// (a real 320/390, which --window-size can't give), zh and en, light and dark, 2x. Each page is shot
// whole (the viewport grown to its height, capped at 2000) with 2x crops of the 待你处理 cards; a page
// wider than its viewport is reported as SIDEWAYS.
//   SHOT_TAG=after bun apps/web/shot-needs-you.ts
// Writes .shots/needs-you/<SHOT_TAG>-web/<w>-<lang>-<theme>.png. SHOT_LANGS, SHOT_WIDTHS, SHOT_THEMES narrow it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.env.SHOT_TAG ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "needs-you", `${TAG}-web`);
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LANGS = (process.env.SHOT_LANGS ?? "zh,en").split(",");
const WIDTHS = (process.env.SHOT_WIDTHS ?? "320,390,1180").split(",").map(Number);
const THEMES = (process.env.SHOT_THEMES ?? "light,dark").split(",");
const CROPS = ".need-item, .onhand-list .decision";

async function startDemo(lang: string, port: number) {
  // A port something else already answers on would be shot instead of this demo: refuse it.
  const taken = await fetch(`http://127.0.0.1:${port}/health`).then(() => true, () => false);
  if (taken) throw new Error(`port ${port} is already in use (set SHOT_PORT)`);
  const dataDir = mkdtempSync(join(tmpdir(), "needs-you-shot-"));
  const proc = spawn("bun", ["apps/web/demo-keep-ends.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return () => proc.kill("SIGKILL");
    } catch {
      /* starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error("demo did not start");
}

const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function shot(conn: CdpConn, lang: string, port: number) {
  for (const theme of THEMES)
    for (const w of WIDTHS) {
      const created = await conn.send("Target.createTarget", { url: "about:blank" });
      const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
      await conn.send("Page.enable", {}, sid);
      await conn.send("Runtime.enable", {}, sid);
      const phone = w <= 500;
      const h0 = phone ? 844 : 900;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h0, deviceScaleFactor: 2, mobile: phone }, sid);
      await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
      await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})}catch{}` }, sid);
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#onhand/full` }, sid);
      // Wait for the board itself (the snapshot comes after the socket), not a fixed time.
      const ready = () => evalIn(conn, `!!document.querySelector(".need-item, .decision")`, sid);
      for (let i = 0; i < 40 && !(await ready()); i++) await sleep(250);
      if (!(await ready())) {
        if (process.env.SHOT_DEBUG) console.log(String(await evalIn(conn, `document.body.innerText.slice(0,300)`, sid)));
        await conn.send("Page.reload", {}, sid);
        for (let i = 0; i < 40 && !(await ready()); i++) await sleep(250);
      }
      await sleep(800);
      const h = (await evalIn(conn, `(()=>{let m=document.documentElement.scrollHeight;for(const e of document.querySelectorAll("*")){if(e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY.match(/auto|scroll/)){m=Math.max(m,e.scrollHeight+(innerHeight-e.clientHeight))}}return m})()`, sid)) as number;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(2000, Math.max(h0, h + 24)), deviceScaleFactor: 2, mobile: phone }, sid);
      await sleep(700);
      const name = `${w}-${lang}-${theme}`;
      const png = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(png.data, "base64"));
      const rects = (await evalIn(conn, `[...document.querySelectorAll(${JSON.stringify(CROPS)})].slice(0,3).map(e=>{const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-12),y:Math.max(0,r.y-12+scrollY),width:Math.min(innerWidth-Math.max(0,r.x-12),r.width+24),height:r.height+24}})`, sid)) as { x: number; y: number; width: number; height: number }[];
      for (const [i, r] of (rects ?? []).entries()) {
        const crop = await conn.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } }, sid);
        writeFileSync(join(OUT, `${name}-card${i + 1}@2x.png`), Buffer.from(crop.data, "base64"));
      }
      // What sticks out past the viewport's right edge, by class, so a clip is found, not guessed.
      const over = (await evalIn(conn, `[...document.querySelectorAll("body *")].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1}).slice(0,8).map(e=>e.tagName.toLowerCase()+"."+String(e.className).split(" ").join(".")+" "+Math.round(e.getBoundingClientRect().right))`, sid)) as string[];
      const sideways = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, sid);
      console.log("shot", name, sideways ? "SIDEWAYS" : "", over?.length ? `past the edge: ${over.join(" | ")}` : "");
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "needs-you-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--hide-scrollbars"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
let port = Number(process.env.SHOT_PORT ?? 7840);
try {
  for (const lang of LANGS) {
    port++;
    const stop = await startDemo(lang, port);
    try {
      await shot(conn, lang, port);
    } catch (e) {
      console.log("FAILED", lang, String(e));
    } finally {
      stop();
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
