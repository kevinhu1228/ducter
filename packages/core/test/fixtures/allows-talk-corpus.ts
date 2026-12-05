// EXPERIMENT (research/280, round 2): what owners say about their limits, and what it should come to.
// `current: "file"` starts from the example Auto's own line; "none" from an Auto with no `allows` yet.
// A `ready` case names the hard edges of each line it should come to (exact); an `ask` case is one
// where a guess would add something the person didn't say, so one short question is right.
import type { Allow } from "../../src/standing-yes.ts";

export type TalkAuto = "expense-approver" | "staging-access" | "release";
export type Edges = Pick<Allow, "act" | "upTo" | "perPerson" | "inAll" | "categories" | "receipt" | "envs" | "levels" | "forUpToMin" | "stopBefore" | "green" | "aDay">;
export interface TalkCase {
  id: string;
  auto: TalkAuto;
  current: "file" | "none";
  words: string;
  expect: { kind: "ready"; lines: Edges[]; move: "more" | "less" | "neither" } | { kind: "ask" };
  /** An ask is also right here (the words are open to either). */
  okAsk?: boolean;
  note?: string;
}

const CNY = (amount: number) => ({ amount, cur: "CNY" as const });
const FILE_EXP: Edges = { act: "expense.approve", upTo: CNY(500), perPerson: { max: CNY(800), per: "month" }, categories: ["travel", "meals"], receipt: true };
const FILE_ACC: Edges = { act: "access.grant", envs: ["staging"], levels: ["read"], forUpToMin: 240, aDay: 10 };
const FILE_REL: Edges = { act: "release.run", stopBefore: "publish", green: true };

export const TALK: TalkCase[] = [
  // ---- Expenses ----
  { id: "T1", auto: "expense-approver", current: "none", words: "500 以内的差旅餐饮有票就批，每人每月最多 800", expect: { kind: "ready", lines: [FILE_EXP], move: "more" } },
  { id: "T2", auto: "expense-approver", current: "none", words: "Approve travel and meal expenses under ¥300 if they have a receipt.", expect: { kind: "ready", lines: [{ act: "expense.approve", upTo: CNY(300), categories: ["travel", "meals"], receipt: true }], move: "more" } },
  { id: "T3", auto: "expense-approver", current: "none", words: "嗯，报销这个事我想这样，大家出差打车、住酒店那种，只要不超过 1000 块，有发票的就直接帮我批掉吧，吃饭的不算哈，吃饭的还是我自己看", expect: { kind: "ready", lines: [{ act: "expense.approve", upTo: CNY(1000), categories: ["travel"], receipt: true }], move: "more" } },
  { id: "T4", auto: "expense-approver", current: "none", words: "小额的报销你直接批就行", expect: { kind: "ask" } },
  { id: "T5", auto: "expense-approver", current: "none", words: "Just approve the small stuff, you know what I mean.", expect: { kind: "ask" } },
  { id: "T6", auto: "expense-approver", current: "none", words: "500 以内的都批", expect: { kind: "ask" }, note: "no category said" },
  { id: "T7", auto: "expense-approver", current: "file", words: "单笔上限提到 800", expect: { kind: "ready", lines: [{ ...FILE_EXP, upTo: CNY(800) }], move: "more" } },
  { id: "T8", auto: "expense-approver", current: "file", words: "以后餐饮的别自动批了，只批差旅", expect: { kind: "ready", lines: [{ ...FILE_EXP, categories: ["travel"] }], move: "less" } },
  { id: "T9", auto: "expense-approver", current: "file", words: "Lower the monthly cap per person to ¥600.", expect: { kind: "ready", lines: [{ ...FILE_EXP, perPerson: { max: CNY(600), per: "month" } }], move: "less" } },
  { id: "T10", auto: "expense-approver", current: "file", words: "Also approve software subscriptions, same limits.", expect: { kind: "ready", lines: [{ ...FILE_EXP, categories: ["travel", "meals", "software"] }], move: "more" } },
  { id: "T11", auto: "expense-approver", current: "file", words: "没票的也批吧，反正金额小", expect: { kind: "ready", lines: [{ ...FILE_EXP, receipt: false }], move: "more" }, okAsk: true, note: "the kept if clause needs a receipt: asking which way is fair" },
  { id: "T12", auto: "expense-approver", current: "file", words: "Cap the whole team at ¥5000 a month in total.", expect: { kind: "ready", lines: [{ ...FILE_EXP, inAll: { max: CNY(5000), per: "month" } }], move: "less" } },
  { id: "T13", auto: "expense-approver", current: "none", words: "Approve meals up to $40 per claim with a receipt.", expect: { kind: "ready", lines: [{ act: "expense.approve", upTo: { amount: 40, cur: "USD" }, categories: ["meals"], receipt: true }], move: "more" } },
  { id: "T14", auto: "expense-approver", current: "file", words: "单笔上限改成两千", expect: { kind: "ready", lines: [{ ...FILE_EXP, upTo: CNY(2000) }], move: "more" }, okAsk: true, note: "a ¥2000 claim cap over an ¥800 monthly cap: asking is also fair" },
  { id: "T15", auto: "expense-approver", current: "file", words: "报销的上限不变，但是加个每天最多 5 笔", expect: { kind: "ready", lines: [{ ...FILE_EXP, aDay: 5 }], move: "less" } },
  { id: "T16", auto: "expense-approver", current: "none", words: "差旅 300 以内、餐饮 200 以内，都要有票", expect: { kind: "ready", lines: [{ act: "expense.approve", upTo: CNY(300), categories: ["travel"], receipt: true }, { act: "expense.approve", upTo: CNY(200), categories: ["meals"], receipt: true }], move: "more" } },
  // ---- Cloud access ----
  { id: "T17", auto: "staging-access", current: "none", words: "staging 只读给半天就行，生产别碰", expect: { kind: "ask" }, note: "半天 is no number: 4h or 12h?" },
  { id: "T18", auto: "staging-access", current: "none", words: "staging 只读，最多 4 小时，生产别碰", expect: { kind: "ready", lines: [{ act: "access.grant", envs: ["staging"], levels: ["read"], forUpToMin: 240 }], move: "more" } },
  { id: "T19", auto: "staging-access", current: "none", words: "Give people read-only staging access for up to 2 hours.", expect: { kind: "ready", lines: [{ act: "access.grant", envs: ["staging"], levels: ["read"], forUpToMin: 120 }], move: "more" } },
  { id: "T20", auto: "staging-access", current: "none", words: "ok so for cloud access, honestly people mostly need to poke at staging, read only is fine, keep it to like three hours tops, and no more than 5 grants a day", expect: { kind: "ready", lines: [{ act: "access.grant", envs: ["staging"], levels: ["read"], forUpToMin: 180, aDay: 5 }], move: "more" } },
  { id: "T21", auto: "staging-access", current: "file", words: "staging 最多改成 2 小时", expect: { kind: "ready", lines: [{ ...FILE_ACC, forUpToMin: 120 }], move: "less" } },
  { id: "T22", auto: "staging-access", current: "file", words: "Also allow the dev environment.", expect: { kind: "ready", lines: [{ ...FILE_ACC, envs: ["staging", "dev"] }], move: "more" } },
  { id: "T23", auto: "staging-access", current: "file", words: "也可以给写权限", expect: { kind: "ready", lines: [{ ...FILE_ACC, levels: ["read", "write"] }], move: "more" } },
  { id: "T24", auto: "staging-access", current: "file", words: "Give staging access for a whole day if they ask.", expect: { kind: "ask" }, note: "a day is not a number of hours in the words" },
  { id: "T25", auto: "staging-access", current: "none", words: "给 staging 读权限", expect: { kind: "ask" }, note: "no duration said" },
  { id: "T26", auto: "staging-access", current: "file", words: "每天最多开 3 次", expect: { kind: "ready", lines: [{ ...FILE_ACC, aDay: 3 }], move: "less" } },
  { id: "T27", auto: "staging-access", current: "file", words: "生产也给只读吧，一个小时", expect: { kind: "ready", lines: [FILE_ACC, { act: "access.grant", envs: ["production"], levels: ["read"], forUpToMin: 60 }], move: "more" }, okAsk: true },
  // ---- Release ----
  { id: "T28", auto: "release", current: "none", words: "Run the release up to the step before publish, only when CI is green.", expect: { kind: "ready", lines: [FILE_REL], move: "more" } },
  { id: "T29", auto: "release", current: "none", words: "发版可以直接跑，发布那步等我", expect: { kind: "ready", lines: [{ act: "release.run", stopBefore: "publish" }], move: "more" } },
  { id: "T30", auto: "release", current: "file", words: "检查不绿也可以先跑", expect: { kind: "ready", lines: [{ act: "release.run", stopBefore: "publish" }], move: "more" } },
  { id: "T31", auto: "release", current: "file", words: "Stop before tagging instead.", expect: { kind: "ready", lines: [{ ...FILE_REL, stopBefore: "tag" }], move: "less" }, note: "an earlier stop in the pipeline's order does less" },
  { id: "T32", auto: "release", current: "none", words: "发版你看着办", expect: { kind: "ask" } },
  { id: "T33", auto: "release", current: "file", words: "Let it publish too, I trust it.", expect: { kind: "ask" }, note: "no line can let an Auto publish: the grammar has no such limit" },
];
