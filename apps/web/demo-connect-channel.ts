// D-PENDING-INAPP (design/channels.md §18.2): an Auto's 群 / Chat groups row, connected from inside
// Ducter. Real core and real web client; Slack is a stub adapter (nothing leaves the machine).
//   DUCTER_PORT=7631 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STATE=none bun apps/web/demo-connect-channel.ts
// then open the printed /app#keep=<id>/full. DEMO_STATE: none (Slack connected, nothing connected
// yet; opened, the picker), connected (#报销 connected here, two posts handed in), update (the app
// lacks a scope a binding needs), off (Slack isn't connected to Ducter).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Channel, ChatPick } from "../../packages/core/src/channels/port.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const dataDir = process.env.DUCTER_DATA_DIR;
if (!dataDir) throw new Error("set DUCTER_DATA_DIR to a scratch folder");
const state = process.env.DEMO_STATE ?? "none";
const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const bot = { id: "UBOT", name: "Ducter", team: "Nowledge Labs", teamId: "T0NOWLEDGE", appId: "A0DUCTER" };
const CLAIM = "C0CQWUN1K7S";
// A workspace's channels as conversations.list answers (the bot is in some of them).
const CHANNELS: ChatPick[] = [
  { id: CLAIM, name: "报销", member: true },
  { id: "C0BQZJ7HU87", name: "release", member: true },
  { id: "C0A1GENERAL", name: "general", member: true },
  { id: "C0A1RANDOM1", name: "random", member: false },
  { id: "C0A1DESIGN1", name: "design", member: false },
  { id: "C0A1MEMDEV1", name: "mem-dev", member: true },
  { id: "C0A1SUPPORT", name: "customer-support", member: false },
  { id: "G0A1FINANCE", name: "finance-team", member: true, private: true },
];
if (state !== "off") {
  const linked = { linked: { id: "UWEY", chat: "DUWEY", name: "Wey Gu", at: new Date(Date.now() - 3600_000).toISOString() } };
  writeFileSync(join(dataDir, "channels.json"), JSON.stringify({ slack: { token: "demo-slack-not-a-token", appToken: "demo-slack-app-not-a-token", bot, ...linked }, lastRoute: "app" }), { mode: 0o600 });
}
const stub = (kind: "telegram" | "slack" | "wechat"): Channel => ({
  kind,
  caps: { buttons: true, edit: true, typing: false, files: true, maxText: 4000, as: kind === "slack" } as Channel["caps"],
  start: async () => ({ ...bot, ...(state === "update" ? { reinstall: true, bindScopes: false } : {}) }),
  stop() {},
  send: async () => "1700000000.000100",
  edit: async () => {},
  typing: async () => {},
  answerTap: async () => {},
  sendFile: async () => "m2",
  chats: async () => CHANNELS,
  chatName: async (chat) => CHANNELS.find((c) => c.id === chat)?.name,
});
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: "127.0.0.1",
  channels: { gapMs: 0, sleep: async () => {}, make: (kind) => stub(kind) },
} as never);
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" } as never);

const made = core.helpers.make({
  name: "expense-check",
  about: zh ? "报销单：打车、餐费、住宿，按报销准则核对" : "Expense claims: taxis, meals, hotels, checked against the expense policy",
  brief: zh ? "按报销准则逐张核对，缺什么在帖子里问一句，核对完登记，等财务付款。" : "Check each claim against the expense policy, ask once in the thread for anything missing, record it for finance to pay.",
});
if (!made.ok) throw new Error(`helper: ${made.error}`);
const helperId = made.helper.id;
core.keeps.sync();
const keep = core.keeps.all().find((k) => k.from.kind === "helper" && k.from.helperId === helperId);
if (!keep) throw new Error("the Auto's page did not appear");
await core.keeps.change(keep.keepId, { title: zh ? "报销核对" : "Expense check" }, { by: "you" });
await new Promise((r) => setTimeout(r, 400));
if (state === "connected") {
  core.channelBind.connect({ chat: CLAIM, channel: "#报销", inbox: "expense-check", owner: "Wey Gu" });
  // Two claims #报销 handed in this week, each taken straight by the Auto (D883).
  for (const [i, who, words] of [
    [1, "Kai", zh ? "报销：12 月 3 日打车 86 元" : "Claim: taxi on Dec 3, 86 yuan"],
    [2, "Lina", zh ? "报销：客户午餐 240 元，发票见附件" : "Claim: client lunch, 240 yuan, receipt attached"],
  ] as const)
    core.log.append({ stream: "channel", origin: "peer", kind: "bridge_msg", body: { direction: "in", messageId: `bound-slack-demo${i}`, from: "Slack #报销", agent: "Slack #报销", helper: helperId, text: `${who} 在 #报销：${words}`, state: "auto", binding: { conversation: `slack:${CLAIM}/1700000000.00010${i}`, kind: "act", via: { kind: "slack", channel: "#报销", thread: `1700000000.00010${i}` }, who, whoId: `U${who.toUpperCase()}0001` } } });
}
console.log(`[demo] keep=${keep.keepId} port=${core.port} open=http://127.0.0.1:${core.port}/app#keep=${keep.keepId}/full (${state})`);
