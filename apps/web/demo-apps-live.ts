// A demo core for D1013: an app that keeps itself current. The person asks for a little app that
// checks new two-bedroom flats each morning; the partner makes it with its own Keep (one call in the
// real tool; here the same two core calls), its first look filled it. For shots of the shelf and the app.
//   DUCTER_PORT=7984 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh bun apps/web/demo-apps-live.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" }], kind: async () => "laptop" },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
const log = core.log;

const w = zh
  ? { ask: "给我做个小应用，每天早上帮我看看静安一万以内的两居新房源", name: "静安两居", said: "做好了，每天早上 8 点自己看一遍，先看的这一轮几分钟就填好。", label: "今天新上的", unit: "套", sub: "静安 两居 月租一万以内", h: "都在这里", none: "今天还没有新上的" }
  : { ask: "Make me a little app that checks new two-bedroom flats in Jing'an under 10k each morning", name: "Jing'an 2-beds", said: "Done: it looks every morning at 8, and its first look fills it in a few minutes.", label: "New today", unit: "", sub: "Jing'an, 2 bed, under ¥10k a month", h: "All of them", none: "Nothing new today" };
const listings = zh
  ? [
      { title: "静安寺 华山路 两室一厅", rent: 9800, size: "78㎡", floor: "6/18 层", from: "链家", seen: "today" },
      { title: "江宁路 昌平路口 两室", rent: 8600, size: "65㎡", floor: "3/6 层", from: "贝壳", seen: "today" },
      { title: "大宁 共和新路 精装两室", rent: 9200, size: "82㎡", floor: "12/24 层", from: "安居客", seen: "earlier" },
      { title: "彭浦新村 两室 近地铁", rent: 7300, size: "60㎡", floor: "5/6 层", from: "链家", seen: "earlier" },
    ]
  : [
      { title: "Jing'an Temple, Huashan Rd, 2 bed", rent: 9800, size: "78㎡", floor: "6 of 18", from: "Lianjia", seen: "today" },
      { title: "Jiangning Rd at Changping Rd, 2 bed", rent: 8600, size: "65㎡", floor: "3 of 6", from: "Beike", seen: "today" },
      { title: "Daning, Gonghexin Rd, 2 bed", rent: 9200, size: "82㎡", floor: "12 of 24", from: "Anjuke", seen: "earlier" },
      { title: "Pengpu, 2 bed near the metro", rent: 7300, size: "60㎡", floor: "5 of 6", from: "Lianjia", seen: "earlier" },
    ];
const html = `<main class="k-app">
<section class="k-sum"><div class="k-sum-label">${w.label}</div><strong class="k-sum-value" id="n"></strong><div class="k-sum-sub">${w.sub}</div></section>
<h2 class="k-h">${w.h}</h2>
<div class="k-list" id="list"></div>
</main>
<script>
function draw(){
  const xs = ducter.get("listings") || [];
  const fresh = xs.filter((x) => x.seen === "today").length;
  const n = document.getElementById("n");
  n.textContent = fresh ? fresh + "${w.unit}" : "${w.none}";
  if (!fresh) n.classList.add("k-none");
  const list = document.getElementById("list");
  list.replaceChildren();
  for (const x of xs) {
    const row = document.createElement("div"); row.className = "k-row";
    const main = document.createElement("div"); main.className = "k-row-main"; main.textContent = x.title;
    const facts = document.createElement("div"); facts.className = "k-facts";
    for (const f of [x.size, x.floor]) { const s = document.createElement("span"); s.textContent = f; facts.append(s); }
    const from = document.createElement("div"); from.className = "k-from"; from.textContent = x.from;
    const v = document.createElement("div"); v.className = "k-row-value"; v.textContent = "¥" + x.rent.toLocaleString();
    const left = document.createElement("div"); left.style.flex = "1"; left.append(main, facts, from);
    row.append(left, v); list.append(row);
  }
  ducter.summary(fresh ? "${zh ? "今天新上 " : "New today: "}" + fresh + "${w.unit}" : "${w.none}");
}
ducter.onChange(draw); draw();
</script>`;

const q = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w.ask } });
const r = core.apps.make(core.persona.id, { name: w.name, html, ask: w.ask, icon: "home", summary: zh ? "今天新上 2套" : "New today: 2" });
if (!r.ok) throw new Error(`demo-apps-live: ${r.error}`);
const id = r.app.id;
const k = await core.keeps!.make({ title: w.name, said: w.ask, brief: "Read new two-bedroom listings; write them to listings.", wake: { at: { kind: "time", every: "day", time: "08:00", zone: "personal", tz: "Asia/Shanghai" } }, speaks: "only when something needs them" });
if (!k.ok) throw new Error(`demo-apps-live: ${k.error}`);
core.apps.giveKeep(id, { id: k.keep.keepId, title: k.keep.title, own: true });
core.apps.put(id, "listings", listings, "partner");
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.said, replyTo: q.seq, app: { id, name: w.name, version: 1, change: "made" } } });
console.log(`demo-apps-live ready on :${process.env.DUCTER_PORT ?? "?"} (${zh ? "zh" : "en"}, app ${id})`);
