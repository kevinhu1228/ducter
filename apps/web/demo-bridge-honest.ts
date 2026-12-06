// D-PENDING-BRIDGEHONEST: the person asked their Codex something through a card 2 h ago and no answer
// came. Mem Cloud gives no read receipt (`receipt_available: false`) and its `bridge follow` answers
// 410 for an older original, so the line says only what Ducter knows. BRIDGE_HONEST_BEFORE=1 draws
// the old line (「…它可能停了」, said from an unknown). The line is the partner's own copy
// (`followLine`), never retyped. Never this machine's Mem, port or data.
//   DUCTER_PORT=7682 DEMO_LANG=zh bun apps/web/demo-bridge-honest.ts
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { followLine } from "../../packages/partner/src/bridge-out.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const before = process.env.BRIDGE_HONEST_BEFORE === "1";
const dataDir = process.env.DUCTER_DATA_DIR || join(mkdtempSync(join(tmpdir(), "ducter-demo-bridge-honest-")), "data");
mkdirSync(dataDir, { recursive: true });
const persona = { id: "default", name: "Ducter", identity: "" };
const HOUR = 3_600_000;
const asked = w("问问我那个 Codex：bridge 那块写到哪了，今晚能不能提 PR？", "Ask my Codex how far the bridge work got, and whether it can open the PR tonight.");
const question = w("bridge 那块写到哪了，今晚能不能提 PR？", "How far did the bridge work get? Can you open the PR tonight?");

let shift = -(2 * HOUR + 10 * 60_000);
const clock = { now: () => Date.now() + shift, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms), clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
process.env.DUCTER_CLOSE_LOOP_REPAIR = "0";
const seed = startCore({ dataDir, port: 0, push: false, persona, ooSource: noOo, clock });
seed.setRunner(stubRunner(seed));
seed.setPartner({ onTrigger() {} });
seed.settings.set({ language: zh ? "zh" : "en", quiet: { start: "23:00", end: "08:00", tz: "Asia/Shanghai" } });
const log = seed.log;
const at = async (ms: number) => {
  await Bun.sleep(20);
  shift = ms;
};

log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: asked } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("好，我替你问它。", "Okay, I'll ask it for you.") } });
await at(-(2 * HOUR + 9 * 60_000));
const sent = {
  direction: "out" as const,
  messageId: "bm-demo-o1",
  opId: "bo-demo-1",
  operation: "op-demo-1",
  decisionId: "d-demo-1",
  contact: "ct-codex",
  to: "Codex",
  agent: "Codex",
  mine: true,
  text: question,
  state: "sent" as const,
};
const e = log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: sent });
await at(-(2 * HOUR) + 5 * 60_000);
log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("在吗，CI 那边怎么样", "Hey, how's CI looking?") } });
const op = { opId: "bo-demo-1", state: "sent" as const, seq: e.seq, first: e.seq, ts: e.ts, sentTs: e.ts, last: sent };
const line = followLine([{ op, asked }], Date.parse(e.ts) + 2 * HOUR + 5 * 60_000, zh ? "zh" : "en", before ? false : undefined);
log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: { ...sent, state: "followed", text: line } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: line } });
await Bun.sleep(200);
await seed.stop();

process.env.DUCTER_CLOSE_LOOP_REPAIR = "0";
const core = startCore({ dataDir, persona, push: false, ooSource: noOo, hostname: process.env.DUCTER_HOST || "127.0.0.1", port: Number(process.env.DUCTER_PORT || 0) });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
console.log(`[demo] bridge honest ${before ? "before" : "after"} at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
console.log(`[demo] line: ${line}`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
