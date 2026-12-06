// D-PENDING-POSE (#374): a pose seen large. The figure card in a demo core (fakes, never the network,
// D808's DEMO_PARTNER_DRAFT), then a tap on a pose: the viewer with that pose on a light and a dark
// ground. 390 and 1400, zh and en, light and dark app paper; three poses (working, needs you with no
// frame of its own, done); 2x crops of the cutout edges; Esc back to the card, its Go untouched; and
// the open and close as frames (the Web Animations paused at set times).
//   DEMO_PARTNER_DRAFT=<a folder holding figure/> [SHOT_PHASE=before] [DUCTER_CHROME=...] bun apps/web/shot-pose-viewer.ts
// Writes .shots/pose-viewer/{after,before}/web-*.png (DUCTER_SHOTS_DIR overrides). Headless Chrome only.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const PHASE = process.env.SHOT_PHASE === "before" ? "before" : "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "pose-viewer", PHASE);
mkdirSync(OUT, { recursive: true });
const FIX = process.env.DEMO_PARTNER_DRAFT;
if (!FIX) throw new Error("set DEMO_PARTNER_DRAFT to a folder holding figure/");
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;
const evalIn = (conn: Cdp, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(port: number, lang: string): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "pose-viewer-"));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_AUTOUPDATE: "0", DEMO_LANG: lang, DEMO_PARTNERS: "1", DEMO_PARTNER_DRAFT: FIX! },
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

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "pose-viewer-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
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
  await evalIn(conn!, `(()=>{const r=[...document.querySelectorAll('.pl-rows button, .pl-row')].find(x=>/Ducter/.test(x.textContent||''));r?.click();return !!r})()`, s);
  await sleep(900);
  await evalIn(conn!, `document.querySelector('.askq.pdraft')?.scrollIntoView({block:'center'})`, s);
  await sleep(900);
  return { s, targetId };
}

type Box = { x: number; y: number; width: number; height: number };
const shoot = async (s: string, name: string, clip?: Box | null) => {
  const shot = await conn!.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, s);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
};
const cardBox = (s: string) => evalIn(conn!, `(()=>{const e=document.querySelector('.askq.pdraft .decision');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x-12,y:r.y-12,width:r.width+24,height:r.height+24}})()`, s) as Promise<Box | null>;
const key = async (s: string, k: string) => {
  await conn!.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: k, windowsVirtualKeyCode: k === "Escape" ? 27 : k === "ArrowRight" ? 39 : 37 }, s);
  await conn!.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k }, s);
};
const tapPose = (s: string, i: number) => evalIn(conn!, `(()=>{const b=document.querySelectorAll('.askq.pdraft .pd-pose-btn')[${i}];b?.click();return !!b})()`, s);
/** The two grounds' figure boxes of the pose shown, for the crops. */
const figs = (s: string) => evalIn(conn!, `[...document.querySelectorAll('.viewer.poses .v-slide[aria-hidden="false"] .pv-ground')].map(g=>{const r=g.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})`, s) as Promise<Box[]>;

try {
  let port = 7991;
  for (const lang of ["zh", "en"] as const) {
    const p = port++;
    demos.push(await startDemo(p, lang));
    for (const paper of ["light", "dark"] as const) {
      for (const w of [390, 1400]) {
        const { s, targetId } = await page(p, lang, paper, w);
        const tag = `${w}-${lang}-${paper}`;
        await shoot(s, `web-card-${tag}`);
        await shoot(s, `web-card-${tag}-card@2x`, await cardBox(s));
        if (PHASE === "before") {
          await conn.send("Target.closeTarget", { targetId });
          continue;
        }
        // Hover on a pose: the pointer says it opens (1400 only; a phone has none).
        if (w > 500) {
          const at = await evalIn(conn, `(()=>{const r=document.querySelectorAll('.askq.pdraft .pd-pose-btn')[4].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`, s);
          await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y }, s);
          await sleep(300);
          await shoot(s, `web-card-hover-${tag}-card@2x`, await cardBox(s));
          await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 }, s);
        }
        // Working (stray specks), then needs you (no frame of its own: idle wearing the mark), then done (a floor shadow).
        await tapPose(s, 1);
        await sleep(700);
        const facts = await evalIn(conn, `(()=>{const d=document.querySelector('.viewer.poses');return d?{label:d.getAttribute('aria-label'),says:d.querySelector('.pv-says')?.textContent,grounds:[...d.querySelectorAll('.v-slide[aria-hidden="false"] .pv-ground')].map(g=>g.getAttribute('aria-label')),sideways:document.documentElement.scrollWidth>innerWidth}:null})()`, s);
        console.log(tag, JSON.stringify(facts));
        await shoot(s, `web-open-working-${tag}`);
        const [wl, wd] = await figs(s);
        if (wl && wd && paper === "light") {
          // The top corner where the specks are, on each ground, 2x.
          await shoot(s, `web-crop-specks-${tag}-light@2x`, { x: wl.x + wl.width * 0.55, y: wl.y, width: wl.width * 0.45, height: wl.height * 0.35 });
          await shoot(s, `web-crop-specks-${tag}-dark@2x`, { x: wd.x + wd.width * 0.55, y: wd.y, width: wd.width * 0.45, height: wd.height * 0.35 });
        }
        await key(s, "ArrowRight");
        await sleep(500);
        await shoot(s, `web-open-needsyou-${tag}`);
        await key(s, "ArrowRight");
        await sleep(300);
        await key(s, "ArrowRight");
        await sleep(500);
        await shoot(s, `web-open-done-${tag}`);
        const [dl, dd] = await figs(s);
        if (dl && dd && paper === "light") {
          // The feet and the floor under them, on each ground, 2x.
          await shoot(s, `web-crop-floor-${tag}-light@2x`, { x: dl.x, y: dl.y + dl.height * 0.6, width: dl.width, height: dl.height * 0.4 });
          await shoot(s, `web-crop-floor-${tag}-dark@2x`, { x: dd.x, y: dd.y + dd.height * 0.6, width: dd.width, height: dd.height * 0.4 });
        }
        // Esc: back to the card as it was, its Go untouched.
        await key(s, "Escape");
        await sleep(500);
        const after = await evalIn(conn, `({viewer:!!document.querySelector('.viewer'),buttons:[...document.querySelectorAll('.askq.pdraft .dk-acts button')].map(b=>b.textContent?.trim()),resolved:!!document.querySelector('.askq.pdraft .resolved')})`, s);
        console.log(tag, "after Esc", JSON.stringify(after));
        await shoot(s, `web-closed-${tag}-card@2x`, await cardBox(s));
        await conn.send("Target.closeTarget", { targetId });
      }
    }
    if (PHASE === "after" && lang === "zh")
      for (const w of [390, 1400]) {
        // The open and the close as frames: the Web Animations paused at set times.
        const { s, targetId } = await page(p, lang, "light", w, true);
        await evalIn(conn, `(async()=>{document.querySelectorAll('.askq.pdraft .pd-pose-btn')[4].click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));document.getAnimations().forEach(a=>a.pause());return document.getAnimations().length})()`, s);
        for (const ms of [0, 80, 160, 240, 320]) {
          await evalIn(conn, `document.getAnimations().forEach(a=>{a.currentTime=${ms}})`, s);
          await sleep(120);
          await shoot(s, `web-frame-open-${w}-${String(ms).padStart(3, "0")}`);
        }
        await evalIn(conn, `document.getAnimations().forEach(a=>a.finish())`, s);
        await sleep(600);
        await evalIn(conn, `(async()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));document.getAnimations().forEach(a=>a.pause());return document.getAnimations().length})()`, s);
        for (const ms of [0, 70, 140, 200, 260]) {
          await evalIn(conn, `document.getAnimations().forEach(a=>{a.currentTime=${ms}})`, s);
          await sleep(120);
          await shoot(s, `web-frame-close-${w}-${String(ms).padStart(3, "0")}`);
        }
        await evalIn(conn, `document.getAnimations().forEach(a=>a.play())`, s);
        await conn.send("Target.closeTarget", { targetId });
      }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}
