// D-PENDING-588 (#588): Settings › 伙伴, a partner's open row. Shots of the real client over demo
// cores (fakes, never the network): a home whose second partner wears a figure of the person's own,
// with an earlier look of it kept beside it (DEMO_FIGURE_DIR, DEMO_FIGURE_MORE), and a home with
// the built-in six only. At 320, 390 and 1180, zh and en, light and dark: the open row (its look
// resting behind 换个样子), 换个样子 open (two groups; the six alone on the plain home), the figure
// opened large from the row (resting, then stepped to done), and the row after Esc; 2x crops of the
// row; the enter of the groups and the viewer's open as frames (zh, light, 390 and 1180).
//   DEMO_FIGURE_DIR=<a figure folder> [SHOT_PHASE=before] [DUCTER_CHROME=...] bun apps/web/shot-partner-looks.ts
// Writes .shots/issue-588/{after,before}/web-*.png (DUCTER_SHOTS_DIR overrides). Headless Chrome only.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const PHASE = process.env.SHOT_PHASE === "before" ? "before" : "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue-588", PHASE);
mkdirSync(OUT, { recursive: true });
const FIG = process.env.DEMO_FIGURE_DIR;
if (!FIG) throw new Error("set DEMO_FIGURE_DIR to a figure folder");
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;
type Box = { x: number; y: number; width: number; height: number };
const evalIn = (conn: Cdp, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(port: number, lang: string, figures: boolean): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "partner-looks-"));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_AUTOUPDATE: "0", DEMO_LANG: lang, DEMO_PARTNERS: "1", ...(figures ? { DEMO_FIGURE_DIR: FIG!, DEMO_FIGURE_MORE: "1" } : { DEMO_FIGURE_DIR: "" }) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  proc.stdout?.resume();
  for (let i = 0; i < 400; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/app`)).ok) break;
    } catch {}
    await sleep(150);
  }
  await sleep(1500);
  return { kill: () => proc.kill() };
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "partner-looks-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("no CDP");
const demos: { kill: () => void }[] = [];

async function page(p: number, lang: string, paper: string, w: number, motion = false) {
  const h = w <= 500 ? 844 : 900;
  const { targetId } = await conn!.send("Target.createTarget", { url: "about:blank" });
  const s = (await conn!.send("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
  await conn!.send("Page.enable", {}, s);
  await conn!.send("Runtime.enable", {}, s);
  await conn!.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: h }, s);
  await conn!.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }, { name: "prefers-reduced-motion", value: motion ? "no-preference" : "reduce" }] }, s);
  await conn!.send("Page.navigate", { url: `http://127.0.0.1:${p}/app` }, s);
  await sleep(1500);
  await evalIn(conn!, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, s);
  await conn!.send("Page.reload", {}, s);
  await sleep(2500);
  await evalIn(conn!, `window.ducterCommand && ducterCommand("partner")`, s);
  await sleep(1400);
  return { s, targetId };
}

const shoot = async (s: string, name: string, clip?: Box | null) => {
  const shot = await conn!.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, s);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
};
/** Opens the row of the partner whose name it holds, and brings it to the top of the view. */
const openRow = (s: string, name: string) =>
  evalIn(conn!, `(()=>{const r=[...document.querySelectorAll('.partners-set .partner-row .g-row-act')].find(x=>(x.textContent||'').includes(${JSON.stringify(name)}));r?.click();return !!r})()`, s);
const toRow = (s: string) => evalIn(conn!, `(()=>{const r=document.querySelector('.partners-set .partner-editing');r?.scrollIntoView({block:'start'});return !!r})()`, s);
const rowBox = (s: string) => evalIn(conn!, `(()=>{const e=document.querySelector('.partners-set .partner-editing');if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-8),y:Math.max(0,r.y-8),width:Math.min(innerWidth,r.width+16),height:Math.min(innerHeight-Math.max(0,r.y-8),r.height+16)}})()`, s) as Promise<Box | null>;
const click = (s: string, sel: string) => evalIn(conn!, `(()=>{const b=document.querySelector(${JSON.stringify(sel)});b?.click();return !!b})()`, s);
const key = async (s: string, k: string) => {
  await conn!.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: k, windowsVirtualKeyCode: k === "Escape" ? 27 : k === "ArrowRight" ? 39 : 37 }, s);
  await conn!.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k }, s);
};
const facts = (s: string) =>
  evalIn(
    conn!,
    `({sideways:document.documentElement.scrollWidth>innerWidth,clipped:[...document.querySelectorAll('.partners-set .partner-editing .fig-name')].filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.textContent),viewer:document.querySelector('.viewer.poses')?.getAttribute('aria-label')??null,says:document.querySelector('.viewer.poses .pv-says')?.textContent??null})`,
    s,
  );

try {
  let port = 7961;
  for (const lang of ["zh", "en"] as const) {
    const home = lang === "zh" ? "小家" : "Home";
    const pf = port++;
    const pp = port++;
    demos.push(await startDemo(pf, lang, true));
    demos.push(await startDemo(pp, lang, false));
    for (const paper of ["light", "dark"] as const) {
      for (const w of [320, 390, 1180]) {
        const tag = `${w}-${lang}-${paper}`;
        // The home with figures of the person's own: the second partner wears one.
        {
          const { s, targetId } = await page(pf, lang, paper, w);
          await shoot(s, `web-rest-${tag}`);
          await openRow(s, home);
          await sleep(500);
          await toRow(s);
          await sleep(400);
          await shoot(s, `web-open-${tag}`);
          await shoot(s, `web-open-${tag}-row@2x`, await rowBox(s));
          console.log(tag, "open", JSON.stringify(await facts(s)));
          if (PHASE === "after") {
            if (await click(s, ".partners-set .partner-look-line button")) {
              await sleep(500);
              await toRow(s);
              await sleep(300);
              await shoot(s, `web-looks-${tag}`);
              await shoot(s, `web-looks-${tag}-row@2x`, await rowBox(s));
              console.log(tag, "looks", JSON.stringify(await facts(s)));
              await click(s, ".partners-set .partner-look-line button");
              await sleep(400);
            }
            // Hover on the figure: the pointer says it opens (wide only; a phone has none).
            if (w > 500) {
              const at = await evalIn(conn, `(()=>{const r=document.querySelector('.partners-set .partner-face button').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`, s);
              await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y }, s);
              await sleep(300);
              await shoot(s, `web-face-hover-${tag}-row@2x`, await rowBox(s));
              await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 }, s);
            }
            await click(s, ".partners-set .partner-face button");
            await sleep(700);
            console.log(tag, "viewer", JSON.stringify(await facts(s)));
            await shoot(s, `web-viewer-idle-${tag}`);
            for (let i = 0; i < 4; i++) await key(s, "ArrowRight"), await sleep(250);
            await sleep(400);
            await shoot(s, `web-viewer-done-${tag}`);
            await key(s, "Escape");
            await sleep(600);
            await shoot(s, `web-closed-${tag}`);
          }
          await conn.send("Target.closeTarget", { targetId });
        }
        // The plain home: the six only (390 and 1180).
        if (w !== 320) {
          const { s, targetId } = await page(pp, lang, paper, w);
          await openRow(s, home);
          await sleep(500);
          await toRow(s);
          await sleep(300);
          if (PHASE === "after") {
            await click(s, ".partners-set .partner-look-line button");
            await sleep(500);
            await toRow(s);
            await sleep(300);
          }
          await shoot(s, `web-plain-${PHASE === "after" ? "looks" : "open"}-${tag}`);
          await shoot(s, `web-plain-${PHASE === "after" ? "looks" : "open"}-${tag}-row@2x`, await rowBox(s));
          await conn.send("Target.closeTarget", { targetId });
        }
      }
    }
    if (PHASE === "after" && lang === "zh")
      for (const w of [390, 1180]) {
        // The enter of the groups and the viewer's open, as frames: the Web Animations paused at set times.
        const { s, targetId } = await page(pf, lang, "light", w, true);
        await openRow(s, home);
        await sleep(600);
        await toRow(s);
        await sleep(300);
        await evalIn(conn, `(async()=>{document.querySelector('.partners-set .partner-look-line button').click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));document.getAnimations().forEach(a=>a.pause());return document.getAnimations().length})()`, s);
        for (const ms of [0, 60, 120, 180, 240]) {
          await evalIn(conn, `document.getAnimations().forEach(a=>{a.currentTime=${ms}})`, s);
          await sleep(120);
          await shoot(s, `web-frame-looks-${w}-${String(ms).padStart(3, "0")}`, await rowBox(s));
        }
        await evalIn(conn, `document.getAnimations().forEach(a=>a.finish())`, s);
        await sleep(400);
        await evalIn(conn, `(async()=>{document.querySelector('.partners-set .partner-face button').click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));document.getAnimations().forEach(a=>a.pause());return document.getAnimations().length})()`, s);
        for (const ms of [0, 80, 160, 240, 320]) {
          await evalIn(conn, `document.getAnimations().forEach(a=>{a.currentTime=${ms}})`, s);
          await sleep(120);
          await shoot(s, `web-frame-viewer-${w}-${String(ms).padStart(3, "0")}`);
        }
        await evalIn(conn, `document.getAnimations().forEach(a=>a.play())`, s);
        await conn.send("Target.closeTarget", { targetId });
      }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}
