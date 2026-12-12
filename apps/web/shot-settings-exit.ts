// D1016: Settings has one way back you can see and reach at every width. Over the real demo home
// (apps/web/demo-settings-real.ts: fakes, never the network), at a phone, an iPad upright (744,
// 820, 1024) and laid flat (1180, 1366), with the status bar's 24 points stood in by --safe-top:
// open Settings, find the visible ‹ 对话, check it sits wholly on screen below the status bar and
// at least 36 tall, tap it and check the conversation is back; then open a pane and check its way
// back (‹ 设置 below 1000, the rail's ‹ 对话 from 1000). Exits non-zero on any miss; shots of each.
//   DUCTER_SHOTS_DIR=.shots bun apps/web/shot-settings-exit.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-exit", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
const SAFE_TOP = 24;

async function startDemo(lang: string, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-exit-data-"));
  const proc = spawn(process.execPath, ["apps/web/demo-settings-real.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_AUTOUPDATE: "0" }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 60000);
    proc.stdout?.on("data", (d: Buffer) => void (String(d).includes("http://127.0.0.1") && (clearTimeout(tm), res())));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => proc.kill() };
}

// The one visible way back: a .set-back that is displayed, with its box.
const VISIBLE_BACK = `(()=>{const xs=[...document.querySelectorAll('.settings-sheet .set-back')].filter(e=>{const s=getComputedStyle(e);const r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0;});return xs.map(e=>{const r=e.getBoundingClientRect();return{text:(e.textContent||'').trim(),x:r.left,y:r.top,w:r.width,h:r.height,list:e.classList.contains('list-back')};});})()`;

const SIZES: [number, number, string][] = [
  [390, 844, "phone"],
  [744, 1133, "ipad-mini-upright"],
  [820, 1180, "ipad-air-upright"],
  [1024, 1366, "ipad-13-upright"],
  [1180, 820, "ipad-air-flat"],
  [1366, 1024, "ipad-13-flat"],
];

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-exit-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const misses: string[] = [];
const demo = await startDemo("zh", 7981);
try {
  for (const [w, h, name] of SIZES) {
    const created = await conn.send("Target.createTarget", { url: "about:blank" });
    const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true, screenWidth: w, screenHeight: h }, sid);
    await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
    const open = async () => {
      await conn.send("Page.navigate", { url: `http://127.0.0.1:7981/app#settings` }, sid);
      for (let i = 0; i < 100 && (await evalIn(conn, "document.readyState", sid)) !== "complete"; i++) await sleep(100);
      await evalIn(conn, `document.documentElement.style.setProperty('--safe-top','${SAFE_TOP}px')`, sid);
      await sleep(1500);
    };
    await open();
    const shot = async (file: string) => {
      const s = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, file), Buffer.from(s.data, "base64"));
    };
    await shot(`${w}-${name}-list.png`);
    const backs = (await evalIn(conn, VISIBLE_BACK, sid)) as { text: string; x: number; y: number; w: number; h: number; list: boolean }[] | null;
    const b = backs?.[0];
    if (!b) misses.push(`${w} ${name}: no visible way back on the list`);
    else {
      if (b.y < SAFE_TOP) misses.push(`${w} ${name}: way back at y=${b.y}, under the status bar`);
      if (b.y + b.h > h || b.x < 0 || b.x + b.w > w) misses.push(`${w} ${name}: way back off screen`);
      if (b.h < 36) misses.push(`${w} ${name}: way back only ${b.h} tall`);
      if (backs!.length > 1) misses.push(`${w} ${name}: ${backs!.length} ways back shown`);
      await evalIn(conn, `[...document.querySelectorAll('.settings-sheet .set-back')].find(e=>getComputedStyle(e).display!=='none')?.click()`, sid);
      await sleep(900);
      if (await evalIn(conn, `!!document.querySelector('.settings-sheet')`, sid)) misses.push(`${w} ${name}: tapping ${b.text} left Settings open`);
      else await shot(`${w}-${name}-back.png`);
    }
    // A pane's way back.
    await open();
    await evalIn(conn, `document.querySelector('[data-page="notify"]')?.click()`, sid);
    await sleep(900);
    await shot(`${w}-${name}-pane.png`);
    const pb = ((await evalIn(conn, VISIBLE_BACK, sid)) as { y: number; h: number; text: string }[] | null)?.[0];
    if (!pb) misses.push(`${w} ${name}: no visible way back in a pane`);
    else if (pb.y < SAFE_TOP) misses.push(`${w} ${name}: a pane's way back under the status bar`);
    console.log(`${w} ${name}: list back ${b ? `"${b.text}" at ${Math.round(b.y)}` : "none"}; pane back ${pb ? `"${pb.text}" at ${Math.round(pb.y)}` : "none"}`);
    await conn.send("Target.closeTarget", { targetId: created.targetId });
  }
} finally {
  demo.kill();
  chrome.kill?.();
}
console.log(misses.length ? `MISSES\n${misses.join("\n")}` : "every width: one way back, seen and reachable");
process.exit(misses.length ? 1 : 0);
