// D842: the picture viewer's tools, before and after, on the web at 390 and 1180, zh and en,
// light and dark: fit, zoomed with the navigator, actual size, rotated, and the toolbar faded
// (or, on touch, the chrome hidden by a tap). 2x crops of the toolbar and the navigator.
// Headless only: no window is activated and no key is pressed.
//
//   DUCTER_CHROME=/path/to/chrome LABEL=after bun apps/web/shot-viewer.ts
//
// The demo core is apps/web/demo-media.ts over the real-looking fixtures in
// .shots/viewer/fixtures: a wide screenshot of this app and a tall phone picture.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const LABEL = process.env.LABEL ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "viewer", LABEL);
const CROP = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "viewer", "crops");
mkdirSync(OUT, { recursive: true });
mkdirSync(CROP, { recursive: true });
const ASSETS = join(ROOT, ".shots", "viewer", "fixtures");
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const evalIn = (conn: CdpConn, expr: string, sid?: string) =>
  conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number, assetsDir: string) {
  const dataDir = mkdtempSync(join(tmpdir(), "viewer-data-"));
  const proc = spawn("bun", ["apps/web/demo-media.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_ASSETS: assetsDir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("up at") && (clearTimeout(tm), res()));
    proc.stderr?.on("data", (d: Buffer) => process.stderr.write(d));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => (proc.kill(), rmSync(dataDir, { recursive: true, force: true })), port };
}

async function shot(conn: CdpConn, sid: string, name: string) {
  await sleep(260);
  const s = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(s.data, "base64"));
  console.log("shot", name);
}

async function crop(conn: CdpConn, sid: string, sel: string, name: string, pad = 12) {
  const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);
  if (!r) return console.log("no crop", name);
  const s = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + 2 * pad, height: r.h + 2 * pad, scale: 2 } }, sid);
  writeFileSync(join(CROP, `${name}.png`), Buffer.from(s.data, "base64"));
  console.log("crop", name);
}

const L = (lang: string) => (lang === "zh" ? { fit: "适合窗口", zoomIn: "放大", zoomOut: "缩小", rotate: "旋转" } : { fit: "Fit", zoomIn: "Zoom in", zoomOut: "Zoom out", rotate: "Rotate" });

async function clickLabel(conn: CdpConn, sid: string, label: string): Promise<boolean> {
  return !!(await evalIn(conn, `(()=>{const b=[...document.querySelectorAll("button")].find(b=>(b.getAttribute("aria-label")||"").trim()===${JSON.stringify(label)});if(!b)return false;b.click();return true;})()`, sid));
}
async function clickSel(conn: CdpConn, sid: string, sel: string): Promise<boolean> {
  return !!(await evalIn(conn, `(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b)return false;b.click();return true;})()`, sid));
}
async function openFirstPicture(conn: CdpConn, sid: string) {
  for (let i = 0; i < 60; i++) {
    const ok = await evalIn(conn, `(()=>{const t=document.querySelector(".scroll [data-media], .turns [data-media]");if(!t)return false;t.click();return true;})()`, sid);
    if (ok) break;
    await sleep(150);
  }
  for (let i = 0; i < 40; i++) {
    if (await evalIn(conn, `!!document.querySelector(".viewer .v-slide img")`, sid)) return true;
    await sleep(150);
  }
  return false;
}
async function resetFit(conn: CdpConn, sid: string) {
  // The level goes to Fit from anywhere but the fit.
  const fit = await evalIn(conn, `(()=>{const b=document.querySelector(".v-tools .v-level");if(!b)return false;b.click();return true;})()`, sid);
  if (!fit) return;
  const at = await evalIn(conn, `(()=>{const b=document.querySelector(".v-tools .v-level");return (b?.textContent??"").trim();})()`, sid);
  await sleep(300);
  if (at !== L("zh").fit && at !== L("en").fit) {
    // It went to actual size; one more tap returns to fit.
    await evalIn(conn, `document.querySelector(".v-tools .v-level")?.click()`, sid);
  }
}
async function dblclick(conn: CdpConn, sid: string, x: number, y: number) {
  for (const clickCount of [1, 2]) {
    await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount }, sid);
    await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount }, sid);
  }
  await sleep(450);
}
async function tap(conn: CdpConn, sid: string, x: number, y: number) {
  await conn.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }, sid);
  await conn.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sid);
  await sleep(550);
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  // The pictures are a real app screenshot in the run's language and a tall photo.
  const assets = mkdtempSync(join(tmpdir(), "viewer-assets-"));
  copyFileSync(join(ASSETS, "sunrise-tall.jpg"), join(assets, "sunrise-tall.jpg"));
  copyFileSync(join(ASSETS, lang === "zh" ? "wide-app.png" : "wide-app-en.png"), join(assets, "shot-task.png"));
  for (const n of ["horizon.jpg", "sonoma-port.jpg", "sonoma.jpg"]) copyFileSync(join(ASSETS, "sunrise-tall.jpg"), join(assets, n));
  for (let i = 1; i <= 10; i++) copyFileSync(join(ASSETS, "sunrise-tall.jpg"), join(assets, `trip${i}.jpg`));
  const demo = await startDemo(lang, port, assets);
  const prof = mkdtempSync(join(tmpdir(), "viewer-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const h = w <= 500 ? 844 : 820;
  const tag = (s: string) => `web-${w}-${lang}-${dark ? "dark" : "light"}-${s}`;
  try {
    const created = await conn.send("Target.createTarget", { url: "about:blank" });
    const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: h }, sid);
    await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
    await conn.send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` }, sid);
    await sleep(1400);
    await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
    await conn.send("Page.reload", {}, sid);
    await sleep(1900);
    if (!(await openFirstPicture(conn, sid))) throw new Error("no viewer opened");
    await sleep(700);
    await shot(conn, sid, tag("fit"));
    if (w >= 700) await crop(conn, sid, ".v-tools", `toolbar-${w}-${lang}-${dark ? "dark" : "light"}`);

    if (LABEL === "before") {
      // What existed: a double tap zooms; there is no toolbar, level, navigator or turn.
      await dblclick(conn, sid, w / 2, h / 2);
      await shot(conn, sid, tag("zoomed"));
    } else {
      if (w <= 500) {
        // A tap on the picture shows or hides the tools and the foot bar together.
        await tap(conn, sid, w / 2, h / 2);
        await shot(conn, sid, tag("chrome-hidden"));
        await tap(conn, sid, w / 2, h / 2);
      }
      const l = L(lang);
      // Zoomed with the navigator (the navigator has room at 700 and wider).
      for (let i = 0; i < 3; i++) {
        await clickLabel(conn, sid, l.zoomIn);
        await sleep(360);
      }
      await shot(conn, sid, tag("zoomed"));
      if (w >= 700) {
        await crop(conn, sid, ".v-tools", `toolbar-zoomed-${w}-${lang}-${dark ? "dark" : "light"}`);
        await crop(conn, sid, ".v-nav", `navigator-${w}-${lang}-${dark ? "dark" : "light"}`);
      }
      // Actual size from the fit.
      await resetFit(conn, sid);
      await clickSel(conn, sid, ".v-tools .v-level");
      await sleep(420);
      await shot(conn, sid, tag("actual"));
      if (w >= 700) await crop(conn, sid, ".v-tools", `toolbar-actual-${w}-${lang}-${dark ? "dark" : "light"}`);
      // A quarter turn: the picture fits again.
      await resetFit(conn, sid);
      await clickLabel(conn, sid, l.rotate);
      await sleep(500);
      await shot(conn, sid, tag("rotated"));
      // The toolbar faded after about two seconds idle (with a pointer).
      if (w >= 700) {
        await resetFit(conn, sid);
        // Back to 0°: the previous state left the picture turned.
        for (let i = 0; i < 3; i++) {
          await clickLabel(conn, sid, l.rotate);
          await sleep(300);
        }
        await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: w / 2, y: h / 2 }, sid);
        await sleep(2450);
        await shot(conn, sid, tag("toolbar-faded"));
        await crop(conn, sid, ".v-tools", `toolbar-faded-${w}-${lang}-${dark ? "dark" : "light"}`);
      }
    }
    await conn.send("Target.closeTarget", { targetId: created.targetId });
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
    rmSync(prof, { recursive: true, force: true });
    rmSync(assets, { recursive: true, force: true });
  }
}

let port = 7561;
for (const lang of ["zh", "en"]) for (const dark of [false, true]) for (const w of [390, 1180]) await runOne(lang, dark, w, port++);
process.exit(0);
