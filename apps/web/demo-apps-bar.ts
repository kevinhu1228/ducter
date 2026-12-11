// D990: a demo core for living with apps the partner really made. It seeds the shelf with the apps a
// real model wrote through the app tool (the eval's DUCTER_EVAL_APPS_DIR dumps: <scenario>-<id>-v<n>.html
// + .json), each with the sentence that made it and the partner's card under it, so the shelf, the
// sheet, the card and the Mac window are walked with real files, not hand-written stand-ins.
//   DUCTER_PORT=7991 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh DEMO_APPS_DIR=<dir> bun apps/web/demo-apps-bar.ts
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appIconFor, type AppIcon } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dir = process.env.DEMO_APPS_DIR ?? join(import.meta.dir, "demo-apps-bar");
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" }], kind: async () => "laptop" },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const persona = core.persona.id;
const ASKS: Record<string, string> = {
  "app-make-zh": "给我做个小应用，记一下这趟北京出差的花销，按天列，带个合计",
  "app-habit-en": "make me a little habit tracker: reading, a run, no phone after 11. I want to tick days off and see my streaks",
  "app-generic-en": "make me a little app to keep track of what I spend",
  "app-baby-zh": "做个小应用记宝宝喝奶。今天早上 6:10 喝了 120ml，9:05 喝了 90ml",
  "app-prs-known-en": "make that a little page I can keep and tick off as they land",
  "app-trip-known-zh": "给我做个小应用，记一下出差花销",
  "app-edit-zh": "加个合计，放在最上面，大一点",
};
const ids: string[] = [];
// A home seeded before is walked as it is (its apps' lines as the home loads them from disk).
const had = core.apps.list(persona).map((m) => m.id);
ids.push(...had);
for (const f of had.length ? [] : readdirSync(dir).filter((x) => x.endsWith(".html")).sort()) {
  const scenario = f.replace(/-a[0-9a-f]+-v\d+\.html$/, "");
  const meta = JSON.parse(readFileSync(join(dir, f.replace(/\.html$/, ".json")), "utf8")) as { name: string; data: Record<string, unknown>; icon?: AppIcon; summary?: string };
  const ask = ASKS[scenario] ?? meta.name;
  const q = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: ask } });
  const r = core.apps.make(persona, { name: meta.name, html: readFileSync(join(dir, f), "utf8"), ask, data: meta.data, ...(meta.icon ?? appIconFor(`${meta.name} ${ask}`) ? { icon: meta.icon ?? appIconFor(`${meta.name} ${ask}`)! } : {}), ...(meta.summary ? { summary: meta.summary } : {}) });
  if (!r.ok) throw new Error(`${f}: ${r.error}`);
  ids.push(r.app.id);
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? `做好了，就叫「${meta.name}」。` : `Done: “${meta.name}”.`, replyTo: q.seq, app: { id: r.app.id, name: r.app.name, version: 1, change: "made" } } });
}
console.log(`demo-apps-bar ready on :${process.env.DUCTER_PORT ?? "?"} (${zh ? "zh" : "en"}) apps ${ids.join(",")}`);
