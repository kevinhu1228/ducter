// D961 (#631) on the web: Settings › 记忆's card for a real disagreement (what differs under
// its heading) and Done for you with the pair the partner settled, then after Undo. From demo-conflictwhy.ts
// in headless Chrome at 390 and 1180, zh and en, light and dark, 2x. Into .shots/conflict-why/web.
//   bun run build:web && bun apps/web/shot-conflictwhy.ts
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "conflict-why", "web");
mkdirSync(OUT, { recursive: true });
const widths = (process.env.WIDTHS ?? "390,1180").split(",").map(Number);
type Box = { x: number; y: number; width: number; height: number };

async function demo(lang: string, port: number) {
  const proc = spawn(process.execPath, ["apps/web/demo-conflictwhy.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: mkdtempSync(join(tmpdir(), "cw-")), DEMO_LANG: lang }, stdio: ["ignore", "inherit", "inherit"] });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return () => proc.kill("SIGKILL");
    } catch {}
    await sleep(120);
  }
  throw new Error("demo did not start");
}
const boxOf = (sel: string, w: number) => `(() => { const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: "start" }); window.scrollBy(0, -16); const b = e.getBoundingClientRect(); return { x: Math.max(0, b.x - 8), y: Math.max(0, b.y - 8), width: Math.min(b.width + 16, ${w}), height: Math.min(b.height + 16, 1400) }; })()`;

let port = 7881;
for (const lang of ["zh", "en"]) {
  const stop = await demo(lang, port);
  try {
    for (const w of widths)
      for (const dark of [false, true]) {
        const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
        const page = await openPage({ width: w, height: w < 600 ? 844 : 900, dark, phone: w < 600 });
        try {
          await page.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` });
          await sleep(500);
          await page.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
          await page.send("Page.reload");
          await sleep(1200);
          await page.eval(`location.hash = "#settings=memory"`);
          await page.waitText(lang === "zh" ? /拿不定/ : /isn.t sure|can.t settle/, 12_000);
          for (let k = 0; k < 40 && !(await page.eval<boolean>(`!!document.querySelector(".mem-check-sec button")`)); k++) await sleep(250);
          await sleep(400);
          if (!(await page.eval<boolean>(`!!document.querySelector(".mem-check-sec")`))) console.log("no card", tag, await page.eval(`location.hash + " " + document.body.innerText.slice(0, 200)`));
          await page.eval(`(() => { const b = document.querySelector(".mem-check-sec button"); b?.click(); })()`);
          await sleep(700);
          const sec = `document.querySelector(".mem-check-sec")`;
          let b = await page.eval<Box | null>(boxOf(sec, w));
          await sleep(300);
          if (b) await page.shot(join(OUT, `web-card-${tag}.png`), b);
          // Done for you: the settled pair with Undo.
          await page.eval(`globalThis.ducterCommand?.("did")`);
          await sleep(1500);
          await page.shot(join(OUT, `web-did-${tag}.png`));
          const card = `[...document.querySelectorAll(".pcard.did")].find((c) => /理顺|Settled/.test(c.textContent || ""))`;
          b = await page.eval<Box | null>(boxOf(card, w));
          await sleep(300);
          if (b) await page.shot(join(OUT, `web-did-item-${tag}.png`), b);
          console.log(tag);
        } finally {
          await page.close();
        }
      }
    // Undo once (zh at 390, light), then the item says Undone.
    const page = await openPage({ width: 390, height: 844, dark: false, phone: true });
    await page.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` });
    await sleep(500);
    await page.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    await page.send("Page.reload");
    await sleep(1500);
    await page.eval(`globalThis.ducterCommand?.("did")`);
    await sleep(1500);
    await page.eval(`(() => { const c = [...document.querySelectorAll(".pcard.did")].find((c) => /理顺|Settled/.test(c.textContent || "")); [...(c?.querySelectorAll("button") ?? [])].find((x) => /撤销|Undo/.test(x.textContent || ""))?.click(); })()`);
    await sleep(2000);
    const card = `[...document.querySelectorAll(".pcard.did")].find((c) => /理顺|Settled/.test(c.textContent || ""))`;
    const b = await page.eval<Box | null>(boxOf(card, 390));
    await sleep(300);
    if (b) await page.shot(join(OUT, `web-did-undone-390-${lang}-light.png`), b);
    await page.close();
  } finally {
    stop();
    port++;
  }
}
