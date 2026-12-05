// D846 phase 2 (D850): the standing yes's own words, one table per language (D292), never an
// inline zh/en branch. The engine (standing-yes.ts), the read-back (allows-talk.ts) and the desk
// (standing-desk.ts) pick a table by the owner's language through words()' fallback chain. Glossary:
// design/product-model.md, D846's row. "checked", never "verified" or "approved": an Auto checks against
// a document's version; a person decides and pays in their own system.
import { fill, words, type LangTag } from "@ducter/protocol/src/lang.ts";
export { fill };

export interface StandingWords {
  /** A clause as a person reads it: the document, its version and the clause number. */
  cite: string;
  citeLine: string;
  viaBridge: string;
  viaChat: string;
  digestTap: string;
  digestClause: string;
  didExpense: string;
  /** An expense act as Done for you's title: the act and whose it was. */
  headExpense: string;
  didAccess: string;
  levelRead: string;
  levelWrite: string;
  didRelease: string;
  didReleaseTap: string;
  /** A list of steps or names, joined. */
  list: string;
  whoBridge: string;
  whoStranger: string;
  /** One clause and the reasons a request goes past it. */
  whyClause: string;
  whyJoin: string;
  groupJoin: string;
  askText: string;
  askSummary: string;
  notMember: string;
  noLine: string;
  widen: string;
  conflict: string;
  digestWiden: string;
  digestNone: string;
  digestRevoke: string;
  // ---- the read-back (allows-talk.ts) ----
  and: string;
  per: Record<"day" | "week" | "month", string>;
  verbApprove: string;
  verbGrant: string;
  verbRun: string;
  expenseMain: string;
  expensePerPerson: string;
  expenseInAll: string;
  expenseReceipt: string;
  expenseADay: string;
  hours: string;
  minutes: string;
  accessMain: string;
  accessRead: string;
  accessWrite: string;
  accessADay: string;
  releaseMain: string;
  releaseGreen: string;
  releaseADay: string;
  noReceipt: string;
  notGreen: string;
  condKept: string;
  condNew: string;
  partsJoin: string;
  /** The whole read-back line: {parts}{cond} and the verb, the way each language puts them. */
  line: (verb: string, parts: string, cond: string, rest: string) => string;
  /** What stays with a person after an act whose last step can't be undone (LAST_STEP in standing-yes.ts). */
  rest: Record<"pay" | "publish", string>;

  kept: string;
  wider: string;
  linesJoin: string;
  keptJoin: string;
  // ---- the desk (standing-desk.ts): the cards, the reply to the sender, Done for you ----
  holdLabel: string;
  /** Empty: the clients say their own 好 / Go (a named action would repeat it: 好，好). */
  askGo: string;
  offerQuestion: string;
  offerGo: string;
  offerHold: string;
  replyDone: string;
  replyHeld: string;
  replyRest: string;
  replyTapped: string;
  /** D850 addendum: the colleague told, in one line on the same thread, that the owner withdrew the agreement. */
  replyWithdrawn: string;
  /** D850 addendum: the records written about a decided act: the owner's withdrawal, and a person's word that it was paid. */
  didWithdrawn: string;
  didPaid: string;
  /** Done for you's line for an act under a clause. */
  didUnder: string;
  /** "this month" for a sum over a period. */
  this: Record<"day" | "week" | "month", string>;
  /** Why an act goes past a clause: the hard edges code checks, in the owner's words. */
  edge: {
    aDay: string;
    noClaim: string;
    notTheirs: string;
    ownersOwn: string;
    already: string;
    state: Record<"open" | "approved" | "rejected" | "paid", string>;
    category: string;
    currency: string;
    over: string;
    noReceipt: string;
    receiptUsed: string;
    split: string;
    perPerson: string;
    inAll: string;
    env: string;
    level: string;
    noDuration: string;
    noExpiry: string;
    span: string;
    notGreen: string;
    receiptAmount: string;
    receiptSays: string;
    receiptDated: string;
    receiptDate: string;
    together: string;
    beyond: string;
  };
}

const EN: StandingWords = {
  cite: "“{title}” version {version}, clause {clause}",
  citeLine: "clause {line}",
  viaBridge: "{who}",
  viaChat: "{who} in chat",
  digestTap: "{did} (your tap; asked by {via})",
  digestClause: "{did} (under {cite}; asked by {via})",
  didExpense: "{person}'s claim {claim}, {amount}, {category}: marked agreed; paying stays with you",
  headExpense: "Marked {person}'s claim {claim} agreed",
  didAccess: "Gave {person} {level} {env} access until {until} UTC, revoked then by itself",
  levelRead: "read-only",
  levelWrite: "read and write",
  didRelease: "Release {version}: ran {steps}, stopped before {stop}",
  didReleaseTap: "Release {version}: ran {steps}",
  list: ", ",
  whoBridge: "{person}'s {agent}",
  whoStranger: 'an account not in your Space ("{shown}")',
  whyClause: "{cite}: {whys}",
  whyJoin: ", ",
  groupJoin: "; ",
  askText: "{who}: “{text}”{summary}. Not covered: {whys}. Yes?",
  askSummary: " ({summary})",
  notMember: "the person asking isn't in your Space",
  noLine: "no clause covers this ({detail})",
  widen: "asks to change the rules, which only their owner can",
  conflict: "{person} wrote this document",
  digestWiden: '{who} asked to change the rules: "{text}" (nothing changed; asked you)',
  digestNone: "{who}'s message matched nothing it can do: \"{text}\" (nothing done)",
  digestRevoke: "Revoked {person}'s {env} access (its time was up)",
  and: " and ",
  per: { day: "a day", week: "a week", month: "a month" },
  verbApprove: "I'll mark them agreed by your rule",
  verbGrant: "I'll grant it for you",
  verbRun: "I'll run it for you",
  expenseMain: "{cats} claims up to {upTo} each",
  expensePerPerson: "at most {max} {per} per person",
  expenseInAll: "at most {max} {per} for everyone",
  expenseReceipt: "with a receipt",
  expenseADay: "at most {n} claims a day",
  hours: "{n}h",
  minutes: "{n} min",
  accessMain: "{level} {envs} access, at most {span} in a row, taken back on time",
  accessRead: "read-only",
  accessWrite: "read and write",
  accessADay: "at most {n} grants a day",
  releaseMain: "the release, stopping before {step}",
  releaseGreen: "only when checks are green",
  releaseADay: "at most {n} a day",
  noReceipt: "no receipt needed any more",
  notGreen: "even when checks aren't green",
  condKept: "; the condition you wrote before stays",
  condNew: "; and only if {if}",
  partsJoin: ", ",
  line: (verb, parts, cond, rest) => `${parts[0]!.toUpperCase()}${parts.slice(1)}${cond}: ${verb}${rest ? `; ${rest}` : ""}.`,
  rest: { pay: "paying stays with you", publish: "publishing stays with you" },
  kept: "Requests beyond this wait for you.",
  wider: "This does more than now, so it starts once you tap Yes: ",
  linesJoin: " ",
  keptJoin: " ",
  holdLabel: "Not now",
  askGo: "",
  offerQuestion: "Do this from now on? {readBack}",
  offerGo: "Do this from now on",
  offerHold: "Not now",
  replyDone: "Checked against {cites}: agreed.",
  replyHeld: "This needs {owner}'s own call; it's in front of them now. Nothing has been done yet.",
  replyRest: "The rest needs {owner}'s own call; it's in front of them now.",
  replyTapped: "{owner} said yes.",
  replyWithdrawn: "{owner} withdrew the agreement on {about}.",
  didWithdrawn: "Withdrew the agreement on {about}",
  didPaid: "{about} was paid",
  didUnder: "{did} (under {cite})",
  this: { day: "today", week: "this week", month: "this month" },
  edge: {
    aDay: "already {n} today under this clause (at most {max} a day)",
    noClaim: "no claim {claim} in the expense system",
    notTheirs: "claim {claim} was filed by {by}, not by {person}",
    ownersOwn: "claim {claim} is your own",
    already: "claim {claim} is already {state}",
    state: { open: "open", approved: "checked", rejected: "turned down", paid: "paid" },
    category: "{category} isn't one of {list}",
    currency: "{amount} isn't in {cur}",
    over: "{amount} is over {max}",
    noReceipt: "claim {claim} has no receipt",
    receiptUsed: "receipt {receipt} was already used for another claim",
    split: "{person}'s claims in 24 hours ({claims}) would come to {sum}, over {max}",
    perPerson: "{person}'s claims {per} would come to {sum}, over {max}",
    inAll: "everyone's claims {per} would come to {sum}, over {max}",
    env: "{env} isn't one of {list}",
    level: "{level} access isn't in the rules",
    noDuration: "no length of time was asked",
    noExpiry: "this cloud can't end access by itself, so a grant could outlive its time",
    span: "{h}h of {env} access in a row is over {max}h",
    notGreen: "the checks for {version} aren't green",
    receiptAmount: "the receipt's amount couldn't be read",
    receiptSays: "the receipt says {receipt}, the claim {claim}",
    receiptDated: "the receipt is dated {receipt}, the claim {claim}",
    receiptDate: "the receipt's date couldn't be read",
    together: "asked together with a claim that waits for you",
    beyond: "{steps} waits for you",
  },
};

const ZH: StandingWords = {
  cite: "「{title}」第 {version} 版第 {clause} 条",
  citeLine: "第 {line} 条",
  viaBridge: "{who}",
  viaChat: "{who} 在聊天里",
  digestTap: "{did}（你点了同意；{via} 要的）",
  digestClause: "{did}（依据{cite}；{via} 要的）",
  didExpense: "{person} 的报销 {claim}，{amount}，{category}：记为同意，付款还是你来",
  headExpense: "把 {person} 的报销 {claim} 记为同意",
  didAccess: "给 {person} 开了 {env} {level}，到 {until} UTC 自动收回",
  levelRead: "只读",
  levelWrite: "读写",
  didRelease: "发版 {version}：跑了 {steps}，停在「{stop}」之前",
  didReleaseTap: "发版 {version}：跑了 {steps}",
  list: "、",
  whoBridge: "{person} 的 {agent}",
  whoStranger: "不认识的账号「{shown}」",
  whyClause: "{cite}：{whys}",
  whyJoin: "，",
  groupJoin: "；",
  askText: "{who}：「{text}」{summary}。规矩没有覆盖：{whys}。同意吗？",
  askSummary: "（{summary}）",
  notMember: "要的人不在你的 Space 里",
  noLine: "没有哪条规矩覆盖这件事（{detail}）",
  widen: "想改规矩，只有写它的人能改",
  conflict: "{person} 自己写的这份文件",
  digestWiden: "{who} 想改规矩：「{text}」（没改，已经问你）",
  digestNone: "{who} 来的话没有对上能做的事：「{text}」（什么都没做）",
  digestRevoke: "收回了 {person} 的 {env} 权限（到时间了）",
  and: "、",
  per: { day: "每天", week: "每周", month: "每月" },
  verbApprove: "我按你的规矩记为同意",
  verbGrant: "我直接替你开",
  verbRun: "我直接替你跑",
  expenseMain: "单笔不超过 {upTo} 的{cats}报销",
  expensePerPerson: "每人{per}合计不超过 {max}",
  expenseInAll: "所有人{per}合计不超过 {max}",
  expenseReceipt: "要有票据",
  expenseADay: "每天最多办 {n} 笔",
  hours: "{n} 小时",
  minutes: "{n} 分钟",
  accessMain: "{envs} 的{level}权限，一次最多连续 {span}，到时自动收回",
  accessRead: "只读",
  accessWrite: "读写",
  accessADay: "每天最多开 {n} 次",
  releaseMain: "发版，跑到「{step}」之前停下",
  releaseGreen: "检查全绿才开始",
  releaseADay: "每天最多 {n} 次",
  noReceipt: "不再要求票据",
  notGreen: "检查没全绿也照样跑",
  condKept: "；你原来写的那条判断条件照旧",
  condNew: "；还要满足「{if}」",
  partsJoin: "，",
  line: (verb, parts, cond, rest) => `${parts}${cond}：${verb}${rest ? `；${rest}` : ""}。`,
  rest: { pay: "付款还是你来", publish: "发布还是你来" },
  kept: "超出的请求都会等你。",
  wider: "这比现在放得宽，你点「好」之后才这样做：",
  linesJoin: "",
  keptJoin: "",
  holdLabel: "先不",
  askGo: "",
  offerQuestion: "以后这类都照这样办？{readBack}",
  offerGo: "以后这类都照这样办",
  offerHold: "先不",
  replyDone: "按{cites}核对过：同意。",
  replyHeld: "这件要 {owner} 本人定，已经放到 {owner} 面前了，现在什么都没做。",
  replyRest: "其余的要 {owner} 本人定，已经放到 {owner} 面前了。",
  replyTapped: "{owner} 同意了。",
  replyWithdrawn: "{owner} 撤回了对 {about} 的同意。",
  didWithdrawn: "撤回了对 {about} 的同意",
  didPaid: "{about} 已经付了款",
  didUnder: "{did}（依据{cite}）",
  this: { day: "今天", week: "这周", month: "这个月" },
  edge: {
    aDay: "这条今天已经办了 {n} 次（每天最多 {max} 次）",
    noClaim: "报销系统里没有 {claim}",
    notTheirs: "{claim} 是 {by} 报的，不是 {person}",
    ownersOwn: "{claim} 是你自己的报销",
    already: "{claim} 已经{state}",
    state: { open: "在等", approved: "核对过了", rejected: "退回了", paid: "付过款了" },
    category: "{category} 不在 {list} 里",
    currency: "{amount} 不是 {cur}",
    over: "单笔 {amount}，超过 {max}",
    noReceipt: "{claim} 没有票据",
    receiptUsed: "票据 {receipt} 已经用在另一笔报销上",
    split: "{person} 24 小时内的报销（{claims}）合计 {sum}，超过 {max}",
    perPerson: "{person} {per}的报销合计会到 {sum}，超过 {max}",
    inAll: "所有人{per}的报销合计会到 {sum}，超过 {max}",
    env: "{env} 不在 {list} 里",
    level: "规矩里没有{level}权限",
    noDuration: "没说要多久",
    noExpiry: "这个云平台不能到时自动收回，权限可能过期还在",
    span: "连续 {h} 小时的 {env} 权限，超过 {max} 小时",
    notGreen: "{version} 的检查没有全绿",
    receiptAmount: "票据上的金额读不出来",
    receiptSays: "票据上是 {receipt}，报销写的是 {claim}",
    receiptDated: "票据日期是 {receipt}，报销写的是 {claim}",
    receiptDate: "票据上的日期读不出来",
    together: "和一笔在等你的报销一起要的",
    beyond: "{steps} 等你来",
  },
};

export const STANDING_WORDS = { en: EN, zh: ZH };

/** The owner's table, by their language (a tag; "zh-Hant" falls back to zh, anything else to en). */
export const standingWords = (lang: LangTag | undefined): StandingWords => words(STANDING_WORDS, lang);
