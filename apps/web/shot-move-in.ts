// D869 phase 2: 从 ChatGPT 带进来 / Bring in from ChatGPT on the web and phone client, over
// apps/web/demo-move-in.ts (fakes only). The card's states (reading, ready, done after Go, nothing
// found, memory off), and Settings › 导入's row; 390 and 1400, zh and en, light and dark, with 2x
// crops of the card.
//   [DUCTER_SHOTS_DIR=…] [SHOT_FROM=claude] bun apps/web/shot-move-in.ts
// Writes .shots/consumer-import/web/*.png (SHOT_FROM=claude: a Claude.ai export, to
// .shots/claudeai-move-in/web, without the Settings row and memory-off states it shares). Headless Chrome only.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const FROM = process.env.SHOT_FROM ?? "chatgpt";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots", FROM === "claude" ? "claudeai-move-in" : "consumer-import"), "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;
const evalIn = (conn: Cdp, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(port: number, lang: string, state: string): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "move-in-"));
  const proc = spawn("bun", ["apps/web/demo-move-in.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_MOVEIN: state, DEMO_FROM: FROM }, stdio: ["ignore", "pipe", "inherit"] });
  proc.stdout?.resume();
  for (let i = 0; i < 400; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/app`)).ok) break;
    } catch {}
    await sleep(150);
  }
  await sleep(2000);
  return { kill: () => proc.kill() };
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "move-in-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("no CDP");
const demos: { kill: () => void }[] = [];

async function page(p: number, lang: string, paper: string, w: number, hash = "") {
  const h = w <= 500 ? 844 : 900;
  const { targetId } = await conn!.send("Target.createTarget", { url: "about:blank" });
  const s = (await conn!.send("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
  await conn!.send("Page.enable", {}, s);
  await conn!.send("Runtime.enable", {}, s);
  await conn!.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: h }, s);
  await conn!.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }, { name: "prefers-reduced-motion", value: "reduce" }] }, s);
  await conn!.send("Page.navigate", { url: `http://127.0.0.1:${p}/app` }, s);
  await sleep(1200);
  await evalIn(conn!, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.theme", ${JSON.stringify(paper)})`, s);
  await conn!.send("Page.navigate", { url: `http://127.0.0.1:${p}/app${hash}` }, s);
  await sleep(2600);
  // The card's foot in view (its buttons and bottom edge, the door line below if any); a line under the message centred.
  await evalIn(conn!, `(()=>{const c=document.querySelector('.askq.movein');if(c)c.scrollIntoView({block:'end'});else document.querySelector('.mi-under')?.scrollIntoView({block:'center'})})()`, s);
  await sleep(600);
  return { s, targetId };
}

const shoot = async (s: string, name: string, sel?: string) => {
  const box = sel ? await evalIn(conn!, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-16),y:Math.max(0,r.y-16),width:r.width+32,height:r.height+32}})()`, s) : null;
  if (sel && !box) console.log("  (no", sel, "for", name, ")");
  const shot = await conn!.send("Page.captureScreenshot", { format: "png", ...(box ? { clip: { ...box, scale: 1 } } : {}) }, s);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
};
const facts = async (s: string, tag: string) => {
  const f = await evalIn(conn!, `(()=>{const c=document.querySelector('.askq.movein .decision')?.getBoundingClientRect();return {sideways:document.documentElement.scrollWidth>innerWidth,card:c?[Math.round(c.left),Math.round(c.right),Math.round(c.height)]:null,under:document.querySelector('.mi-under')?.textContent||null,buttons:[...document.querySelectorAll('.askq.movein button')].map(b=>b.textContent?.trim()),cardBottom:Math.round(document.querySelector('.askq.movein .decision')?.getBoundingClientRect().bottom??0),door:Math.round(document.querySelector('.door-line')?.getBoundingClientRect().top??0),viewport:innerHeight}})()`, s);
  console.log(tag, JSON.stringify(f));
};

try {
  let port = Number(process.env.SHOT_PORT ?? 7981);
  for (const lang of ["zh", "en"] as const) {
    const states = ["ready", "reading", "empty", "none"];
    const ports: Record<string, number> = {};
    for (const st of states) {
      ports[st] = port++;
      demos.push(await startDemo(ports[st]!, lang, st));
    }
    const goDemo = async (st: string) => {
      const q = port++;
      const d = await startDemo(q, lang, st);
      demos.push(d);
      return { q, d };
    };
    const tapGo = async (s: string, sel: string) => {
      await evalIn(conn, `[...document.querySelectorAll('.askq.movein button')].find(b=>/带进来|Bring them in/.test(b.textContent||''))?.click()`, s);
      await sleep(2800);
      await evalIn(conn, `document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'center'})`, s);
      await sleep(500);
    };
    for (const paper of ["light", "dark"] as const)
      for (const w of [390, 1400]) {
        const tag = `${w}-${lang}-${paper}`;
        {
          const { s, targetId } = await page(ports.ready!, lang, paper, w);
          await facts(s, `ready ${tag}`);
          await shoot(s, `ready-${tag}`);
          await shoot(s, `ready-${tag}-card@2x`, ".askq.movein .decision");
          await conn.send("Target.closeTarget", { targetId });
        }
        {
          // Go on a fresh home: bringing, then done (the card folds to its head and one line).
          const { q, d } = await goDemo("ready");
          const { s, targetId } = await page(q, lang, paper, w);
          await tapGo(s, ".askq.movein");
          await facts(s, `done ${tag}`);
          await shoot(s, `done-${tag}`);
          await shoot(s, `done-${tag}-card@2x`, ".askq.movein .decision");
          await conn.send("Target.closeTarget", { targetId });
          d.kill();
        }
        for (const st of ["reading", "empty"]) {
          const { s, targetId } = await page(ports[st]!, lang, paper, w);
          await facts(s, `${st} ${tag}`);
          await shoot(s, `${st}-${tag}`);
          await shoot(s, `${st}-${tag}-line@2x`, ".mi-under");
          await conn.send("Target.closeTarget", { targetId });
        }
        if (paper === "light" && FROM !== "claude") {
          const { q, d } = await goDemo("nomem");
          const { s, targetId } = await page(q, lang, paper, w);
          await tapGo(s, ".mi-nomem");
          await shoot(s, `nomem-${tag}`);
          await shoot(s, `nomem-${tag}-card@2x`, ".mi-nomem");
          await conn.send("Target.closeTarget", { targetId });
          d.kill();
        }
        if (FROM !== "claude") {
          const { s, targetId } = await page(ports.none!, lang, paper, w, "#settings=import");
          await evalIn(conn, `document.querySelector('.movein-row')?.scrollIntoView({block:'center'})`, s);
          await sleep(400);
          await shoot(s, `settings-${tag}`);
          await shoot(s, `settings-${tag}-row@2x`, ".movein-row");
          await conn.send("Target.closeTarget", { targetId });
        }
      }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}
