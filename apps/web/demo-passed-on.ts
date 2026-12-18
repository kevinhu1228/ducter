// A demo core for the Slack-thread switch (hel, 2026-12-10): in a colleague's Slack thread the
// person asked Ducter 「小玛看一下？」, the default switched it to 小玛, and 小玛 answered there.
// The default's conversation shows a line under the person's words that 小玛 has it; 小玛's shows
// where the words came from, with a link that opens them in Slack, and its answer.
// Real core and real web client; no model, no network.
//   DUCTER_PORT=7862 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-passed-on.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
if (!process.env.DUCTER_DATA_DIR) throw new Error("set DUCTER_DATA_DIR to a scratch folder");
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, partners: true, hostname: "127.0.0.1" });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.setPartnerFactory(() => ({ onTrigger() {} }));
core.settings.set({ language: zh ? "zh" : "en" });
core.partners.set("default", { about: w("工作、代码和发布", "work, code and releases") });
const r = core.partners.add({ name: w("小玛", "Ma"), about: w("GTM growth hacker，增长、投放和文案", "GTM growth hacker: growth, ads and copy") });
if (!r.ok) throw new Error(r.error);
const ma = r.partner.id;
const log = core.log;

log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("更新到 0.1.207 了：打开交给同一个助手两次的任务，Mac 应用不再崩溃。", "Updated to 0.1.207: opening a task handed to the same helper twice no longer crashes the Mac app.") } });
const thread = { app: "slack" as const, said: [{ who: "other" as const, name: "Steam.yang", text: w("@Siwei 看一眼，Pricing 页 FAQ 第二版", "@Siwei take a look: the pricing page FAQ, version 2") }] };
const ask = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("小玛看一下？", "Ma, can you take a look?"), via: "slack", thread } });
const link = "https://acme.slack.com/archives/C0BS3DXMZEF/p1796877301062319?thread_ts=1796873969.579239&cid=C0BS3DXMZEF";
const passed = log.append({ stream: `channel:${ma}`, origin: "user", kind: "user_msg", persona: ma, body: { text: w("小玛看一下？", "Ma, can you take a look?"), thread, passed: { from: "default", via: "slack", seq: ask.seq, link } } });
log.append({ stream: "channel", origin: "system", kind: "passed_on", body: { aboutSeq: ask.seq, to: ma, how: "switch" } });
log.append({ stream: `channel:${ma}`, origin: "partner", kind: "ai_msg", persona: ma, body: { replyTo: passed.seq, text: w("第二版 P1 和 P3 可以了。P2 还写着 SAVE20，上一版就建议去掉：常驻的码会让原价失去意义。改成「选年付，省 20%」就好。", "Version 2's P1 and P3 are good. P2 still names SAVE20, which I asked to drop last time: a standing code makes the list price meaningless. \"Pay yearly, save 20%\" is enough.") } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("community #1185 的两处修复已通过独立复审，CI 还在跑，跑完我再看。", "The two fixes on community #1185 passed an independent review; CI is still running, and I'll look again when it's done.") } });
console.log(`demo-passed-on on ${core.url} · ${zh ? "zh" : "en"} · ${ma}`);
