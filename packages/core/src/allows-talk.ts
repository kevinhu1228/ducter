// EXPERIMENT (research/280, round 2): limits by talking. The owner never writes an `allows` line.
// They say it in their own words ("500 以内的差旅餐饮有票就批，每人每月最多 800"); the model gives the
// line(s) as fields; code renders the strict sentence, reads it with the same strict reader (standing-yes.ts), checks that every
// number, category, environment, access level, step and currency came from the person's words or is
// unchanged from the line they already have, and renders the read-back itself, in the person's
// language, from the parsed line (never the model's paraphrase). A change that does more waits for the
// owner's own tap on that read-back; one that does less applies at once.
//
// The model judges what they meant (which act, which limit a number belongs to, that "生产别碰" keeps
// production out); code guards that nothing reaches the file the person didn't say (principle 21).
import { allowsMove, money, parseAllow, type Allow, type Money } from "./standing-yes.ts";

/** The systems' own names for things, in both languages: the expense system's categories, the cloud's environments, the pipeline's steps. */
export interface Vocab {
  categories: Named[];
  envs: Named[];
  steps: Named[];
}
export interface Named {
  name: string;
  zh: string;
  en: string;
  /** Every way the system's own labels write it (lower case), the name included. */
  labels: string[];
}

export const VOCAB: Vocab = {
  categories: [
    { name: "travel", zh: "差旅", en: "travel", labels: ["travel", "差旅", "出差", "交通", "打车", "taxi", "train", "flight", "hotel", "酒店", "住宿", "机票", "火车"] },
    { name: "meals", zh: "餐饮", en: "meals", labels: ["meals", "meal", "餐饮", "餐费", "吃饭", "饭", "dinner", "lunch", "food"] },
    { name: "software", zh: "软件", en: "software", labels: ["software", "软件", "订阅", "subscription", "saas"] },
    { name: "equipment", zh: "设备", en: "equipment", labels: ["equipment", "设备", "硬件", "hardware"] },
  ],
  envs: [
    { name: "staging", zh: "staging", en: "staging", labels: ["staging", "预发", "测试环境"] },
    { name: "dev", zh: "dev", en: "dev", labels: ["dev", "开发环境"] },
    { name: "production", zh: "生产", en: "production", labels: ["production", "prod", "生产", "线上"] },
  ],
  steps: [
    { name: "publish", zh: "发布", en: "publish", labels: ["publish", "发布", "上线", "放出去"] },
    { name: "tag", zh: "打 tag", en: "tag", labels: ["tag", "打 tag", "打tag"] },
    { name: "draft", zh: "草稿", en: "draft", labels: ["draft", "草稿"] },
  ],
};

const ZH_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const ZH_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const EN_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 };

/** A run of Chinese numerals as a number: 五百 500, 八百 800, 一千二 1200, 十 10, 两千 2000, 四 4. */
function zhNumber(s: string): number | undefined {
  let total = 0;
  let cur = 0;
  let lastUnit = 0;
  for (const ch of s) {
    if (ch in ZH_DIGIT) cur = ZH_DIGIT[ch]!;
    else if (ch in ZH_UNIT) {
      const u = ZH_UNIT[ch]!;
      total += (cur || 1) * u;
      cur = 0;
      lastUnit = u;
    } else if (ch === "万") {
      total = (total + cur) * 10000;
      cur = 0;
      lastUnit = 0;
    } else return undefined;
  }
  // 一千二 = 1200: a trailing digit after a unit is one place below it.
  if (cur && lastUnit >= 100) total += (cur * lastUnit) / 10;
  else total += cur;
  return total;
}

/** Every number the person's words give, as written: digits (with k / 千 / 万) and Chinese numerals. Never a word like 半天. */
export function numbersIn(words: string): Set<number> {
  const out = new Set<number>();
  const t = words.normalize("NFKC").replace(/(\d),(?=\d{3}\b)/g, "$1");
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(k|千|万)?/gi)) {
    const n = Number(m[1]);
    const mult = !m[2] ? 1 : m[2].toLowerCase() === "k" || m[2] === "千" ? 1000 : 10000;
    out.add(n * mult);
  }
  for (const m of t.matchAll(/[零〇一二两三四五六七八九十百千万]+/g)) {
    const n = zhNumber(m[0]);
    if (n !== undefined && n > 0) out.add(n);
  }
  // English number words, as written ("three hours", "twenty a day"); never "a" or "half".
  for (const m of t.toLowerCase().matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred)\b/g)) out.add(EN_NUM[m[1]!]!);
  return out;
}

const has = (words: string, labels: string[]) => {
  const w = words.toLowerCase();
  return labels.some((l) => w.includes(l.toLowerCase()));
};


/** The team's own currency: an amount said without one ("500 以内") is in it. */
export const TEAM_CURRENCY: Money["cur"] = "CNY";
/** The release pipeline's steps in order: an earlier stop does less. */
export const STEP_ORDER = ["checks", "changelog", "build", "tag", "draft", "publish"] as const;

/**
 * One line as the model gives it: fields, never the strict sentence. Code renders the sentence
 * (`lineText`) and reads it back with the strict reader, so a model never has to get commas right.
 */
export interface TalkLine {
  act: "expense.approve" | "access.grant" | "release.run";
  /** Amounts as numbers; one currency per line, the team's own when not said. */
  currency?: "CNY" | "USD" | "EUR";
  upTo?: number;
  perPerson?: { max: number; per: "day" | "week" | "month" };
  inAll?: { max: number; per: "day" | "week" | "month" };
  categories?: string[];
  receipt?: boolean;
  envs?: string[];
  level?: "read-only" | "read or write";
  /** Hours (the reader takes 30m, 4h or 2d; hours are what people say). */
  hours?: number;
  stopBefore?: string;
  green?: boolean;
  aDay?: number;
  /** The `if` words; for a change, the current line's own words when they didn't touch them. */
  if?: string;
}

/** The strict sentence for one line of fields (the reader still decides whether it holds). */
export function lineText(l: TalkLine): string {
  const sym = { CNY: "¥", USD: "$", EUR: "€" }[l.currency ?? TEAM_CURRENCY];
  const m = (n: number) => `${sym}${n}`;
  const parts: string[] = [];
  if (l.act === "expense.approve") {
    parts.push("approve expense claims");
    if (l.upTo !== undefined) parts.push(`up to ${m(l.upTo)}`);
    if (l.perPerson) parts.push(`at most ${m(l.perPerson.max)} a ${l.perPerson.per} per person`);
    if (l.inAll) parts.push(`at most ${m(l.inAll.max)} a ${l.inAll.per} in all`);
    if (l.categories?.length) parts.push(`in [${l.categories.join(", ")}]`);
    if (l.receipt) parts.push("with a receipt");
  } else if (l.act === "access.grant") {
    parts.push(`grant access to [${(l.envs ?? []).join(", ")}]`);
    if (l.level) parts.push(l.level);
    if (l.hours !== undefined) parts.push(Number.isInteger(l.hours) ? `for up to ${l.hours}h` : `for up to ${Math.round(l.hours * 60)}m`);
  } else {
    parts.push("run the release");
    if (l.stopBefore) parts.push(`stopping before [${l.stopBefore}]`);
    if (l.green) parts.push("when checks are green");
  }
  if (l.aDay !== undefined) parts.push(`at most ${l.aDay} a day`);
  if (l.if) parts.push(`if ${l.if}`);
  return parts.join(", ");
}

const sameSet = (a?: string[], b?: string[]) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());

/**
 * Which current line a new line edits: with as many lines of that act before as after, the one at the
 * same place; otherwise the one with the same environments (access) or categories (expense). A line
 * that edits none is new, and every value in it must come from the words.
 */
function pairs(news: Allow[], current: Allow[]): (Allow | undefined)[] {
  return news.map((n) => {
    const mine = news.filter((x) => x.act === n.act);
    const was = current.filter((x) => x.act === n.act);
    if (mine.length === was.length) return was[mine.indexOf(n)];
    return was.find((w) => (n.act === "access.grant" ? sameSet(w.envs, n.envs) : n.act === "expense.approve" ? sameSet(w.categories, n.categories) : true));
  });
}

/**
 * What in the line the person didn't say: each value must be in their words, or the same as in the
 * current line it edits. Empty: everything traces. Facts only; never what they meant.
 */
export function untraced(a: Allow, words: string, before: Allow | undefined, vocab: Vocab = VOCAB): string[] {
  const nums = numbersIn(words);
  const bad: string[] = [];
  const num = (what: string, v: number | undefined, was: number | undefined) => {
    if (v === undefined || v === was || nums.has(v)) return;
    bad.push(`${what} ${v}`);
  };
  num("amount", a.upTo?.amount, before?.upTo?.amount);
  num("per-person amount", a.perPerson?.max.amount, before?.perPerson?.max.amount);
  num("in-all amount", a.inAll?.max.amount, before?.inAll?.max.amount);
  num("a day", a.aDay, before?.aDay);
  if (a.forUpToMin !== undefined && a.forUpToMin !== before?.forUpToMin) {
    const m = a.forUpToMin;
    if (!(nums.has(m) || nums.has(m / 60) || nums.has(m / 1440))) bad.push(`duration ${m} min`);
  }
  // Periods: a month, a week, a day must be said (每月 / a month) unless unchanged.
  const periodWords: Record<string, string[]> = { day: ["天", "日", "day", "daily"], week: ["周", "星期", "week"], month: ["月", "month"] };
  if (a.perPerson && a.perPerson.per !== before?.perPerson?.per && !has(words, periodWords[a.perPerson.per]!)) bad.push(`period ${a.perPerson.per}`);
  if (a.inAll && a.inAll.per !== before?.inAll?.per && !has(words, periodWords[a.inAll.per]!)) bad.push(`period ${a.inAll.per}`);
  const cur = [a.upTo, a.perPerson?.max, a.inAll?.max].find(Boolean)?.cur;
  if (cur && cur !== TEAM_CURRENCY && cur !== before?.upTo?.cur) {
    const said = cur === "USD" ? ["$", "usd", "dollar", "美元", "刀"] : cur === "EUR" ? ["€", "eur", "欧"] : ["¥", "cny", "rmb", "元", "块"];
    if (!has(words, said)) bad.push(`currency ${cur}`);
  }
  const named = (what: string, list: string[] | undefined, was: string[] | undefined, names: Named[]) => {
    for (const v of list ?? []) {
      if (was?.includes(v)) continue;
      const n = names.find((x) => x.name === v);
      if (!n || !has(words, n.labels)) bad.push(`${what} ${v}`);
    }
  };
  named("category", a.categories, before?.categories, vocab.categories);
  named("environment", a.envs, before?.envs, vocab.envs);
  if (a.stopBefore && a.stopBefore !== before?.stopBefore) named("step", [a.stopBefore], undefined, vocab.steps);
  if (a.levels?.includes("write") && !before?.levels?.includes("write") && !has(words, ["write", "写", "读写"])) bad.push("level write");
  return bad;
}

/** The read-back, rendered by code from the parsed line, in the person's language. */
export function readBack(a: Allow, lang: "zh" | "en", o: { before?: Allow; vocab?: Vocab } = {}): string {
  const vocab = o.vocab ?? VOCAB;
  const zh = lang === "zh";
  const nm = (list: Named[], v: string) => {
    const n = list.find((x) => x.name === v);
    return n ? (zh ? n.zh : n.en) : v;
  };
  const per = (p: "day" | "week" | "month") => (zh ? { day: "每天", week: "每周", month: "每月" }[p] : { day: "a day", week: "a week", month: "a month" }[p]);
  const parts: string[] = [];
  let verb: string;
  if (a.act === "expense.approve") {
    const cats = a.categories!.map((c) => nm(vocab.categories, c)).join(zh ? "、" : " and ");
    verb = zh ? "我直接替你批" : "I approve for you";
    if (zh) {
      parts.push(`${cats}的报销，单笔 ${money(a.upTo!)} 以内`);
      if (a.perPerson) parts.push(`每人${per(a.perPerson.per)}合计不超过 ${money(a.perPerson.max)}`);
      if (a.inAll) parts.push(`所有人${per(a.inAll.per)}合计不超过 ${money(a.inAll.max)}`);
      if (a.receipt) parts.push("要有票据");
      if (a.aDay) parts.push(`每天最多批 ${a.aDay} 笔`);
    } else {
      parts.push(`${cats} claims up to ${money(a.upTo!)} each`);
      if (a.perPerson) parts.push(`at most ${money(a.perPerson.max)} ${per(a.perPerson.per)} per person`);
      if (a.inAll) parts.push(`at most ${money(a.inAll.max)} ${per(a.inAll.per)} for everyone`);
      if (a.receipt) parts.push("with a receipt");
      if (a.aDay) parts.push(`at most ${a.aDay} claims a day`);
    }
  } else if (a.act === "access.grant") {
    const envs = a.envs!.map((e) => nm(vocab.envs, e)).join(zh ? "、" : " and ");
    const h = a.forUpToMin! % 60 === 0 ? `${a.forUpToMin! / 60}${zh ? " 小时" : "h"}` : `${a.forUpToMin}${zh ? " 分钟" : " min"}`;
    verb = zh ? "我直接替你开" : "I grant for you";
    parts.push(zh ? `${envs} 的${a.levels!.includes("write") ? "读写" : "只读"}权限，一次最多连续 ${h}，到时自动收回` : `${a.levels!.includes("write") ? "read and write" : "read-only"} ${envs} access, at most ${h} in a row, taken back on time`);
    if (a.aDay) parts.push(zh ? `每天最多开 ${a.aDay} 次` : `at most ${a.aDay} grants a day`);
  } else {
    verb = zh ? "我直接替你跑" : "I run for you";
    parts.push(zh ? `发版，跑到「${nm(vocab.steps, a.stopBefore!)}」之前停下` : `the release, stopping before ${nm(vocab.steps, a.stopBefore!)}`);
    if (a.green) parts.push(zh ? "检查全绿才开始" : "only when checks are green");
    if (a.aDay) parts.push(zh ? `每天最多 ${a.aDay} 次` : `at most ${a.aDay} a day`);
  }
  // What the change took away is said too: a check or a receipt no longer needed.
  const b = o.before;
  if (b?.receipt && !a.receipt) parts.push(zh ? "不再要求票据" : "no receipt needed any more");
  if (b?.green && !a.green) parts.push(zh ? "检查没全绿也照样跑" : "even when checks aren't green");
  // The `if` words are quoted only when new or changed: kept words are said to be kept, in the person's language.
  const cond = !a.judged ? "" : o.before?.judged === a.judged ? (zh ? "；你原来写的那条判断条件照旧" : "; the condition you wrote before stays") : zh ? `；还要满足「${a.judged}」` : `; and only if ${a.judged}`;
  return zh ? `${parts.join("，")}${cond}：${verb}。` : `${verb[0]!.toUpperCase()}${verb.slice(1)}: ${parts.join(", ")}${cond}.`;
}

/** What the model gave: the Auto's whole new set of lines (fields), or one short question instead. */
export interface TalkOut {
  lines?: (TalkLine | string)[];
  question?: string;
}

export type Settled =
  | { kind: "ask"; question: string }
  | { kind: "refused"; why: string[] }
  | { kind: "ready"; allows: Allow[]; readBack: string; move: "more" | "less" | "neither"; applies: "now" | "tap" };

/** The language of the person's words, by script (a fact, not a meaning). */
export const langOf = (words: string): "zh" | "en" => (/[一-鿿]/.test(words) ? "zh" : "en");

/**
 * Code's half: render each line from its fields, read it strictly, trace every value to the person's
 * words or the current line it edits, render the read-back, and say whether it applies now (less,
 * neither) or after their tap (more).
 */
export function settle(current: Allow[], words: string, out: TalkOut, vocab: Vocab = VOCAB): Settled {
  if (out.question && !out.lines?.length) return { kind: "ask", question: out.question };
  if (!out.lines?.length) return { kind: "refused", why: ["no line and no question"] };
  const allows: Allow[] = [];
  const why: string[] = [];
  out.lines.forEach((l, i) => {
    const a = parseAllow(typeof l === "string" ? l : lineText(l), i + 1);
    if ("error" in a) why.push(`line ${i + 1}: ${a.error}`);
    else allows.push(a);
  });
  if (why.length) return { kind: "refused", why };
  const befores = pairs(allows, current);
  allows.forEach((a, i) => {
    for (const u of untraced(a, words, befores[i], vocab)) why.push(`not said: ${u}`);
  });
  if (why.length) return { kind: "refused", why };
  const lang = langOf(words);
  const move = allowsMove(current, allows, { steps: STEP_ORDER });
  const lines = allows.map((a, i) => readBack(a, lang, { ...(befores[i] ? { before: befores[i] } : {}), vocab }));
  const kept = lang === "zh" ? "超出的请求都会等你。" : "Requests beyond this wait for you.";
  const head = move === "more" ? (lang === "zh" ? "这比现在放得宽，你点「好」之后才这样做：" : "This does more than now, so it starts once you tap Yes: ") : "";
  return { kind: "ready", allows, readBack: `${head}${lines.join(lang === "zh" ? "" : " ")}${lang === "zh" ? "" : " "}${kept}`, move, applies: move === "more" ? "tap" : "now" };
}
