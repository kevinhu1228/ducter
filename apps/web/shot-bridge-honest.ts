// D-PENDING-BRIDGEHONEST: the conversation's S3 line when Mem gives no receipt, from a real demo core
// (apps/web/demo-bridge-honest.ts) in headless Chrome, at 390 and 1400, zh or en, light or dark.
//   DUCTER_PORT=7682 DEMO_LANG=zh bun apps/web/demo-bridge-honest.ts &
//   SHOT_PORT=7682 SHOT_LANG=zh SHOT_DARK=0 SHOT_NAME=after bun apps/web/shot-bridge-honest.ts
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "bridge-honest");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const PORT = process.env.SHOT_PORT ?? "7682";
const LANG = process.env.SHOT_LANG === "en" ? "en" : "zh";
const DARK = process.env.SHOT_DARK === "1";
const NAME = process.env.SHOT_NAME ?? "after";
const WANT = LANG === "zh" ? "回了我马上告诉你" : "I'll tell you as soon as";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
async function waitFor(conn: CdpConn, sid: string, expr: string, n = 200): Promise<boolean> {
  for (let i = 0; i < n; i++) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return true;
    await sleep(120);
  }
  return false;
}

const prof = mkdtempSync(join(tmpdir(), "bridge-honest-cdp-"));
const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
try {
  for (const width of [390, 1400]) {
    const created = await conn.send("Target.createTarget", { url: "about:blank" });
    const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    const h = width < 500 ? 844 : 900;
    await conn.send("Emulation.setDeviceMetricsOverride", { width, height: h, deviceScaleFactor: 2, mobile: width < 500, screenWidth: width, screenHeight: h }, sid);
    await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: DARK ? "dark" : "light" }] }, sid);
    await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})}catch{}` }, sid);
    await conn.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` }, sid);
    if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(WANT)})`))) {
      throw new Error(`the line never showed; got ${String(await evalIn(conn, "document.body?.innerText?.slice(0,2000)", sid))}`);
    }
    await sleep(1500);
    const s = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
    const file = join(OUT, `web-${width}-${LANG}-${DARK ? "dark" : "light"}-${NAME}.png`);
    writeFileSync(file, Buffer.from(s.data, "base64"));
    console.log("shot", file);
    await conn.send("Target.closeTarget", { targetId: created.targetId });
  }
} finally {
  try {
    await conn.send("Browser.close");
  } catch {}
  try {
    chrome.proc?.kill();
  } catch {}
}
