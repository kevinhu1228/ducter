// The picture viewer's hand on the web: zoomed past the fit, a mouse drag on the picture itself
// pans it one to one, and the navigator's frame follows; at the fit a drag never moves it. Real
// pointer events in headless Chrome (no window is activated, no key is pressed); frames go to
// .shots/viewer-pan/<LABEL>/ and the measured pans print as JSON.
//
//   LABEL=after bun apps/web/shot-viewer-pan.ts
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const LABEL = process.env.LABEL ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "viewer-pan", LABEL);
mkdirSync(OUT, { recursive: true });
const ASSETS = process.env.VIEWER_FIXTURES ?? join(ROOT, ".shots", "viewer", "fixtures");
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) =>
  conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);

async function startDemo(port: number, assetsDir: string) {
  const dataDir = mkdtempSync(join(tmpdir(), "viewer-pan-data-"));
  const proc = spawn("bun", ["apps/web/demo-media.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: "en", DEMO_ASSETS: assetsDir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("up at") && (clearTimeout(tm), res()));
    proc.stderr?.on("data", (d: Buffer) => process.stderr.write(d));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return () => (proc.kill(), rmSync(dataDir, { recursive: true, force: true }));
}

const pose = (conn: CdpConn, sid: string) =>
  evalIn(conn, `(()=>{const i=document.querySelector(".viewer .v-slide img");const e=document.querySelector(".v-nav-eye");const m=/translate\\(([-\\d.e]+)px, ([-\\d.e]+)px\\)/.exec(i?.style.transform??"");return{x:m?+m[1]:null,y:m?+m[2]:null,eye:e?{l:e.style.left,t:e.style.top}:null,cursor:getComputedStyle(document.querySelector(".viewer .stage")).cursor};})()`, sid);

async function drag(conn: CdpConn, sid: string, x: number, y: number, dx: number, dy: number, steps = 10) {
  await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, sid);
  await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 }, sid);
  for (let i = 1; i <= steps; i++) {
    await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + (dx * i) / steps, y: y + (dy * i) / steps, button: "left", buttons: 1 }, sid);
    await sleep(16);
  }
  await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x + dx, y: y + dy, button: "left", buttons: 0, clickCount: 1 }, sid);
}

async function shot(conn: CdpConn, sid: string, name: string) {
  await sleep(300);
  const s = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(s.data, "base64"));
}

const assets = mkdtempSync(join(tmpdir(), "viewer-pan-assets-"));
copyFileSync(join(ASSETS, "wide-app-en.png"), join(assets, "shot-task.png"));
for (const n of ["sunrise-tall.jpg", "horizon.jpg", "sonoma-port.jpg", "sonoma.jpg"]) copyFileSync(join(ASSETS, "sunrise-tall.jpg"), join(assets, n));
for (let i = 1; i <= 10; i++) copyFileSync(join(ASSETS, "sunrise-tall.jpg"), join(assets, `trip${i}.jpg`));
const port = 7591;
const stop = await startDemo(port, assets);
const prof = mkdtempSync(join(tmpdir(), "viewer-pan-cdp-"));
const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const W = 1180, H = 820;
const report: Record<string, unknown> = {};
try {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false, screenWidth: W, screenHeight: H }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
  await sleep(1400);
  await evalIn(conn, `localStorage.setItem("ducter.lang","en")`, sid);
  await conn.send("Page.reload", {}, sid);
  await sleep(1900);
  for (let i = 0; i < 60; i++) {
    if (await evalIn(conn, `(()=>{const t=document.querySelector(".scroll [data-media], .turns [data-media]");if(!t)return false;t.click();return true;})()`, sid)) break;
    await sleep(150);
  }
  await sleep(900);
  if (!(await evalIn(conn, `!!document.querySelector(".viewer .v-slide img")`, sid))) throw new Error("the viewer did not open");
  for (let i = 0; i < 3; i++) {
    await evalIn(conn, `[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")==="Zoom in")?.click()`, sid);
    await sleep(380);
  }
  await sleep(400);
  const z0 = await pose(conn, sid);
  await shot(conn, sid, "web-1180-zoomed-before-drag");
  await drag(conn, sid, W / 2, H / 2, -120, -80);
  await sleep(120);
  const z1 = await pose(conn, sid);
  await shot(conn, sid, "web-1180-zoomed-after-drag");
  report.zoomed = { before: z0, after: z1 };
  // Back at the fit (0): a drag does nothing harmful.
  await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: "0", text: "0" }, sid);
  await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: "0" }, sid);
  await sleep(500);
  // At the fit: a drag does nothing harmful.
  const fit0 = await pose(conn, sid);
  await drag(conn, sid, W / 2, H / 2, 40, 0);
  await sleep(500);
  report.fit = { before: fit0, after: await pose(conn, sid), stillOpen: await evalIn(conn, `!!document.querySelector(".viewer")`, sid) };
  // A plain click on the picture at the fit leaves it open (only the bare stage beside it closes).
  await drag(conn, sid, W / 2, H / 2, 0, 0, 1);
  await sleep(500);
  report.fitClick = { stillOpen: await evalIn(conn, `!!document.querySelector(".viewer")`, sid) };
  await shot(conn, sid, "web-1180-fit-after-click-and-drag");
  await conn.send("Target.closeTarget", { targetId: created.targetId });
} finally {
  conn.close();
  chrome.proc.kill();
  stop();
  rmSync(prof, { recursive: true, force: true });
  rmSync(assets, { recursive: true, force: true });
}
console.log(JSON.stringify(report, null, 1));
process.exit(0);
