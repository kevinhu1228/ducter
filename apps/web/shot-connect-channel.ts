// D-PENDING-INAPP (design/channels.md §18.2): the Auto page's chat-groups row from the real web client
// against demo-connect-channel.ts, in headless Chrome at 390 and 1400, zh and en, light and dark:
// the whole page, and the row in each state (not connected, the picker, a channel the app isn't in,
// connected, needs an update, Slack off), 2x. Into .shots/connect-channel/web. One demo per state
// and language (their ports and keeps):
//   RUNS="none:zh:7641:kp_…,none:en:7642:kp_…,connected:zh:…,update:…,off:…" bun apps/web/shot-connect-channel.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "connect-channel", "web");
mkdirSync(OUT, { recursive: true });
const runs = (process.env.RUNS ?? "").split(",").filter(Boolean).map((r) => {
  const [state, lang, port, keep] = r.split(":");
  return { state: state!, lang: lang as "zh" | "en", port: Number(port), keep: keep! };
});
if (!runs.length) throw new Error("RUNS is needed (state:lang:port:keep, comma-separated)");
const widths = (process.env.WIDTHS ?? "390,1400").split(",").map(Number);

type Box = { x: number; y: number; width: number; height: number };
// The groups row: the edit-row whose label is the groups label.
const rowSel = (label: string) => `(() => [...document.querySelectorAll(".kp-rules .edit-row")].find((r) => r.querySelector(".k")?.textContent === ${JSON.stringify(label)}))()`;
const boxOfRow = (label: string, w: number) => `(() => {
  const r = ${rowSel(label)};
  if (!r) return null;
  r.scrollIntoView({ block: "center" });
  const b = r.getBoundingClientRect();
  return { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: Math.min(b.width + 24, ${w}), height: Math.min(b.height + 24, 900) };
})()`;

for (const run of runs) {
  const label = run.lang === "zh" ? "群" : "Chat groups";
  for (const w of widths) {
    for (const dark of [false, true]) {
      const page = await openPage({ width: w, height: w < 600 ? 844 : 1000, dark, phone: w < 600 });
      try {
        await page.send("Page.navigate", { url: `http://127.0.0.1:${run.port}/app` });
        await sleep(600);
        await page.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(run.lang)})`);
        await page.send("Page.navigate", { url: `http://127.0.0.1:${run.port}/app#keep=${run.keep}/full` });
        await sleep(200);
        await page.send("Page.reload");
        if (!(await page.waitText(new RegExp(label, "i"), 10_000))) throw new Error(`no groups row at ${w} ${run.lang} ${dark}`);
        await sleep(600);
        const name = (s: string) => `web-${s}-${w}-${run.lang}-${dark ? "dark" : "light"}`;
        const closed = run.state === "none" ? "not-connected" : run.state === "update" ? "needs-update-closed" : run.state === "off" ? "slack-off-closed" : run.state;
        await page.shot(join(OUT, `${name(closed)}-page.png`));
        let b = await page.eval<Box | null>(boxOfRow(label, w));
        await sleep(250);
        if (b) await page.shot(join(OUT, `${name(closed)}.png`), b);
        // Opened: the picker (or why there is none).
        await page.eval(`(() => { const r = ${rowSel(label)}; (r?.tagName === "BUTTON" ? r : r?.querySelector("button"))?.click(); })()`);
        await sleep(900);
        const opened = run.state === "none" ? "picker" : run.state === "update" ? "needs-update" : run.state === "off" ? "slack-off" : "connected-open";
        b = await page.eval<Box | null>(boxOfRow(label, w));
        await sleep(250);
        if (b) await page.shot(join(OUT, `${name(opened)}.png`), b);
        if (run.state === "none") {
          // A channel the app isn't in: its /invite line and link.
          await page.eval(`(() => [...document.querySelectorAll(".kg-list .select-row")].find((x) => x.textContent.includes("#random"))?.click())()`);
          await sleep(400);
          b = await page.eval<Box | null>(boxOfRow(label, w));
          await sleep(250);
          if (b) await page.shot(join(OUT, `${name("bot-not-in-channel")}.png`), b);
          // A channel it is in, picked: Connect is on.
          await page.eval(`(() => [...document.querySelectorAll(".kg-list .select-row")].find((x) => x.textContent.includes("#报销"))?.click())()`);
          await sleep(400);
          b = await page.eval<Box | null>(boxOfRow(label, w));
          await sleep(250);
          if (b) await page.shot(join(OUT, `${name("picked")}.png`), b);
          // Searching.
          await page.eval(`(() => { const i = document.querySelector(".kg .find-field input"); if (!i) return; i.value = "rel"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
          await sleep(400);
          b = await page.eval<Box | null>(boxOfRow(label, w));
          await sleep(250);
          if (b) await page.shot(join(OUT, `${name("search")}.png`), b);
        }
        if (run.state === "connected") {
          // 移除 asks in place.
          await page.eval(`(() => [...document.querySelectorAll(".kg-mine button")].find((x) => /移除|Remove/.test(x.textContent))?.click())()`);
          await sleep(400);
          b = await page.eval<Box | null>(boxOfRow(label, w));
          await sleep(250);
          if (b) await page.shot(join(OUT, `${name("remove-ask")}.png`), b);
        }
        console.log(name(run.state));
      } finally {
        await page.close();
      }
    }
  }
}
