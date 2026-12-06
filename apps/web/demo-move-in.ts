// D869 phase 2: 从 ChatGPT 带进来 / Bring in from ChatGPT, in a demo core (fakes only: a fake export,
// a pretend Mem that keeps nothing, never the network or this machine's Mem). The person says they
// used ChatGPT and sends its export; Ducter's card comes under it, and a scripted partner says the
// one line about what the export can't hold.
//   DUCTER_PORT=7797 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh DEMO_MOVEIN=ready bun apps/web/demo-move-in.ts
// DEMO_MOVEIN: ready (the card), reading (held mid-read), empty (nothing to bring), nomem (memory
// off: Go writes nothing and the card comes again), none (no export sent: the Settings row).
import { startCore, stubRunner, realClock } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import { emptyChatGptConversations, fakeChatGptZip } from "../../packages/core/test/fake-chatgpt-export.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const state = process.env.DEMO_MOVEIN ?? "ready";
const mem = {
  async add() {
    if (state === "nomem") return { ok: false as const, reason: "not_configured", message: "Memory is off for this partner.", why: "off" };
    return { ok: true as const };
  },
};
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  clock: realClock,
  moveIn: { mem, readDelayMs: state === "reading" ? 24 * 3_600_000 : 600 },
  work: { defaultZone: "Asia/Shanghai" },
});
core.setRunner(stubRunner(core));
core.settings.set({ language: zh ? "zh" : "en" } as never);
const log = core.log;

log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? "早。今天想先弄点什么？" : "Morning. What would you like to start with today?" } });
await Bun.sleep(30);

// The scripted partner: after the card is there, the one line about what the export can't hold.
core.setPartner({
  onTrigger(e) {
    if (e.kind !== "user_msg" || process.env.DEMO_MOVEIN_BEFORE === "1") return;
    setTimeout(() => {
      const empty = state === "empty";
      const text = zh
        ? `${empty ? "这份导出里没找到能带的。" : "读完了，能带进来的在上面，你点了才放进记忆。"}ChatGPT 的导出里没有它存下的记忆清单。想要全的，跟 ChatGPT 说这句，把回答贴给我：「把你记得的关于我的事都列出来，一行一条，带上日期。」`
        : `${empty ? "Nothing in that export to bring over." : "Read it. What can come over is above; nothing goes in until you say so."} ChatGPT's export doesn't include its saved memories as a list. For the rest, say this to ChatGPT and paste me the answer: "List everything you remember about me, one per line, with the date."`;
      log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text, replyTo: e.seq } });
    }, 400);
  },
});

if (state !== "none") {
  const ref = core.media.put(fakeChatGptZip(state === "empty" ? emptyChatGptConversations() : undefined), { sent: true, name: "chatgpt-export-2026-12-06.zip" });
  log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: zh ? "我以前一直用 ChatGPT，这是它的导出" : "I used ChatGPT until now. Here's its export", media: [ref] } });
}

console.log(`[demo] move-in demo is up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
