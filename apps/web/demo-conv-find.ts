// D838 (#437): a demo home for 在对话里找 / Find in the conversation: two partners, weeks of
// talk with links, numbers and decisions, the task cards and reports shown in the conversation,
// and one task's inside that must never be found.
//   DUCTER_PORT=7978 DUCTER_DATA_DIR=/tmp/conv-find DEMO_LANG=zh bun apps/web/demo-conv-find.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1", partners: true });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const DAY = 86_400_000;
let skew = 0;
const at = (daysAgo: number, minutes: number) => new Date(Date.now() - daysAgo * DAY + minutes * 60_000).toISOString();

const defaultTalk: [string, string][] = [
  [w("上周说的温室（greenhouse）报价，王磊回了吗？", "Did Wang Lei reply about the greenhouse quote from last week?"), w("回了：他说 4 万 8 那一档可以，但要我们下周三前给个正式报价单。我把日期记在任务里了。", "He did: the 48,000 option works for him, but he needs a formal quote by next Wednesday. I put the date on the task.")],
  [w("把 greenhouse 的报价单发出去", "Send the greenhouse quote"), w("好，我开个任务做报价单，做好给你看。", "On it: I'll open a task for the quote and show you when it's ready.")],
  [w("ducter.ai 的证书什么时候到期？", "When does the ducter.ai certificate expire?"), w("12 月 18 日。Cloudflare 上自动续期开着，但那张卡上个月过期了，要换一张。", "18 December. Auto-renew is on at Cloudflare, but the card on file expired last month; it needs a new one.")],
  [w("王磊的电话是多少来着", "What was Wang Lei's number again?"), w("138 0013 8000，上次在 11 月 18 日的邮件里给的。", "138 0013 8000, from the mail on 18 November.")],
  [w("周五的评审几点", "What time is Friday's review?"), w("下午 3 点，线上，链接我放在日历那条里了。", "3 pm, online; the link is on the calendar entry.")],
  [w("把报价单的税也写上", "Include tax in the quote"), w("写上了：报价含 6% 增值税，总价 5 万 880。", "Included: 6% VAT, 50,880 in all.")],
  [w("这份报价单先别发，我再看看", "Hold the quote for now; I want another look"), w("好，先放着。任务停在等你，你看完说一声。", "Okay, it's held. The task waits for you; say when you've read it.")],
  [w("greenhouse 那个项目的预算表在哪", "Where's the budget sheet for the greenhouse project?"), w("在「给你做的」里：greenhouse-budget-2026.xlsx，昨天下午做的。", "In Made for you: greenhouse-budget-2026.xlsx, made yesterday afternoon.")],
  [w("下周三之前提醒我发正式报价", "Remind me to send the formal quote before next Wednesday"), w("记下了：下周二上午 9 点提醒你。", "Noted: I'll remind you at 9 next Tuesday morning.")],
  [w("王磊说付款要 30 天账期，我们接受吗", "Wang Lei wants 30-day terms; do we accept?"), w("我查了上一份合同，是 15 天。30 天会压现金流，建议先回 15 天，可以给他一个 45 天的选项但要加 2%。", "I checked the last contract: 15 days. Thirty days would squeeze cash flow. I'd answer 15 days first, with a 45-day option at 2% more.")],
];
const miraTalk: [string, string][] = [
  [w("小米周六的牙医约在几点？", "What time is Mia's dentist on Saturday?"), w("9 点半，社区诊所，带上上次的片子。", "9:30, the community clinic. Bring last time's X-ray.")],
  [w("提醒我周五晚上把车充满电", "Remind me to charge the car on Friday evening"), w("好，周五晚上 8 点提醒你。", "Okay, I'll remind you at 8 on Friday evening.")],
  [w("家里还有牛奶吗", "Do we have milk at home?"), w("购物清单上还有两盒没买，周四之前买好。", "Two cartons are still on the shopping list; they'll be bought by Thursday.")],
  [w("妈妈的复诊是哪天", "When is Mum's follow-up?"), w("12 月 9 日上午，心内科，上次开的药吃到 12 月 8 日。", "9 December in the morning, cardiology. The pills run out on 8 December.")],
];

const seed = (stream: string, talk: [string, string][], tag: string) => {
  for (let i = 0; i < talk.length; i++) {
    skew = -(talk.length - i) * 3 * DAY;
    const u = log.append({ stream, origin: "user", kind: "user_msg", body: { text: talk[i]![0] } });
    const ai = log.append({ stream, origin: "partner", kind: "ai_msg", body: { text: talk[i]![1], replyTo: u.seq } });
    if (i === 1) {
      // The task card under the message that started it: its title and line are findable; the
      // task's own inside (below) is not.
      const id = `t_${tag}_quote`;
      log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: talk[i]![0].replace(/[?？]$/, ""), project: "", place: { kind: "none" }, harness: "codex", brief: talk[i]![0] } });
      log.append({ stream: `task:${id}`, origin: "task", kind: "task_event", body: { taskId: id, role: "tool", tool: { name: "bash", output: "greenhouse secret internal margin 62%" } } });
      core.tasks.setState(id, "working", "hot");
      log.append({ stream, origin: "partner", kind: "subject_card", body: { card: { key: `task:${id}`, msgSeq: u.seq, title: w("greenhouse 报价单，周三前发", "The greenhouse quote, out by Wednesday"), state: "working", line: w("含税 5 万 880，等你看一眼", "50,880 with tax, waiting for your look"), at: at(0, -20), taskId: id } } });
    }
    if (i === 7) {
      log.append({ stream, origin: "partner", kind: "living_msg", body: { items: [{ taskId: `${tag}_report`, kind: "done", title: w("greenhouse 预算表", "The greenhouse budget"), text: w("做好了：greenhouse-budget-2026.xlsx，含三年测算", "Done: greenhouse-budget-2026.xlsx, with three years of projections") }] } });
    }
    if (i === 9) {
      log.append({ stream, origin: "partner", kind: "decision", body: { decisionId: `d_${tag}_terms`, question: w("王磊要 30 天账期，回 15 天还是接受 30 天？", "Wang Lei wants 30 days; answer 15, or accept 30?"), goLabel: w("回 15 天", "Answer 15"), defaultOption: "hold", reversible: true } });
    }
    void ai;
  }
  skew = 0;
};

core.partners.set("default", { about: w("工作、代码和发布", "work, code and releases") });
seed("channel", defaultTalk, "w");
const p = core.partners.add({ name: w("小雅", "Mira"), look: "sage", about: w("家里的事", "home and family") });
if (p.ok) seed(`channel:${p.partner.id}`, miraTalk, "h");

console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
