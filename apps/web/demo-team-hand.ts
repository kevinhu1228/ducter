// D839: a teammate in a chat-app thread asks to hand an item to an Auto, and the Auto keeps a rule
// for another teammate. The card is code's (no partner relay): Steam.yang wants PR 保姆 to take
// mem#11441 — 接下 / 以后 Steam.yang 交来的都接 / 先不; the Auto's page carries the quiet rule for
// Lina, opened in the page's own state (DEMO_OPEN_RULE=1) to 移除 / Remove.
//   DUCTER_PORT=7620 DEMO_LANG=zh bun apps/web/demo-team-hand.ts
// then open /app#onhand/full (the card in 等你) and /app#keep=<id>/full (the rule; the id printed).
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const scratch = mkdtempSync(join(tmpdir(), "ducter-demo-team-hand-"));
const dataDir = process.env.DUCTER_DATA_DIR || join(scratch, "data");
mkdirSync(dataDir, { recursive: true });
const persona = { id: "default", name: "Ducter", identity: "" };
const seed = startCore({ dataDir, port: Number(process.env.DUCTER_PORT ?? 7620), push: false, persona, ooSource: noOo });
seed.setRunner(stubRunner(seed));
seed.setPartner({ onTrigger() {} });
seed.settings.set({ language: zh ? "zh" : "en" });

// The Auto the teammate wants, on this home (a helper with an address).
const made = seed.helpers.make({
  name: zh ? "PR 保姆" : "PR Babysitter",
  about: zh ? "盯交给它的 PR，修 CI 和评审意见到能合并" : "Watches the PRs handed to it, fixes CI and review comments until they can merge",
  brief: zh ? "只盯交给你的 PR：CI 挂了去修，评审意见逐条处理，做到能合并，绝不自己合并。" : "Only the PRs handed to you: fix failing CI, work through review comments, get them ready to merge, never merge.",
});
if (!made.ok) throw new Error(`helper: ${made.error}`);
seed.keeps.sync();
const keep = seed.keeps.all().find((k) => k.from.kind === "helper" && k.from.helperId === made.helper.id);
if (!keep) throw new Error("the Auto's page did not appear");

// A teammate's ask with no rule: the one card for the person, nothing handed.
const asked = seed.teamHands.ask({
  keep,
  helper: made.helper,
  text: zh ? "接手 mem#11441：CI 红了，评审还有三条意见" : "Take over mem#11441: CI is red and there are three review comments",
  from: { chat: "slack", who: "Steam.yang", name: "Steam.yang", thread: "1700000000.000100", messageId: "1700000000.000200" },
});
if (!("asked" in asked)) throw new Error(`the card: ${JSON.stringify(asked)}`);

// The rule another teammate earned earlier: one quiet line on the Auto's page.
seed.teamHands.addRule(keep.keepId, "slack", "Lina");

console.log(`[demo] card=${asked.asked} keep=${keep.keepId} port=${seed.port} open=http://127.0.0.1:${seed.port}/app#onhand/full and http://127.0.0.1:${seed.port}/app#keep=${keep.keepId}/full`);
