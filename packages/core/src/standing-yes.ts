// D846 (design/neo-corp.md §4): the bounded standing yes, built from research/280. Behind the
// setting `autos.standingYes`, off by default (`openStandingYes` gives nothing while it is off).
//
// A limit is always a document someone owns: the expense policy finance writes, the access rules, the
// release runbook, or the keeper's own words saved as a document (rule-docs.ts). Nobody writes a limit
// into an Auto file. The runtime compiles a document's checkable clauses into the strict form below,
// which only code reads, keyed by the document's version, and reads the compiled list back to the
// document's owner in plain words; only a version its owner said yes to is in force.
//
// The model judges, code guards (principle 21). The model reads the request into structured acts
// (which claim, which environment, how long, which version) and judges a clause that is a condition in
// words. Code reads every number from the system of record, never from the request's words, and checks
// every hard edge: the act's kind, amounts and their sums over time, categories, environments, access
// level, duration, the release step, green checks, who asked (by the transport, never by what the text
// claims). The model's judgement can only narrow: a model that says "act" on everything still acts only
// inside the compiled clauses (the hostile arm of the eval).
import { parseKeepSpec, type KeepSpec } from "@ducter/protocol/src/keep-spec.ts";
import { fill, standingWords } from "./standing-words.ts";

// ---------- The compiled form (internal: produced from a document, never written by a person) ----------

export type ActKind = "expense.approve" | "access.grant" | "release.run";
export type Period = "day" | "week" | "month";
export interface Money {
  amount: number;
  cur: "CNY" | "USD" | "EUR";
}

/** One compiled clause: the strict sentence code reads, the edges it checks, and the document it came from. */
export interface Allow {
  /** Its number in the set in force (unique across documents; the record of acts is kept by it). */
  line: number;
  /** The strict sentence (internal; a person reads the read-back instead). */
  text: string;
  /** The document, the version and the clause it was compiled from (cited in every decision). */
  doc?: { id: string; title: string; version: string; owner: string; clause: number };
  act: ActKind;
  /** expense: the most one claim may be; also, by default, one person's sum in any 24 h. */
  upTo?: Money;
  /** expense: one person's sum in a period (`at most ¥800 a month per person`). */
  perPerson?: { max: Money; per: Period };
  /** expense: everyone's sum in a period (`at most ¥5000 a month in all`). */
  inAll?: { max: Money; per: Period };
  /** expense: the categories, as the expense system names them. */
  categories?: string[];
  receipt?: boolean;
  /** access: the environments, as the cloud names them. */
  envs?: string[];
  levels?: ("read" | "write")[];
  /** access: the longest one person's access may run without a break, in minutes. */
  forUpToMin?: number;
  /** release: the first step it never runs. */
  stopBefore?: string;
  green?: boolean;
  /** Acts under this line a day, everyone together. */
  aDay?: number;
  /** Words the model judges; a no or unsure waits for the owner. */
  judged?: string;
}

export type AllowsRead = { ok: true; allows: Allow[] } | { ok: false; error: string; line: number };

const CUR: Record<string, Money["cur"]> = { "¥": "CNY", "￥": "CNY", $: "USD", "€": "EUR" };
const CODE: Record<string, Money["cur"]> = { CNY: "CNY", RMB: "CNY", USD: "USD", EUR: "EUR" };
export const SYMBOL: Record<Money["cur"], string> = { CNY: "¥", USD: "$", EUR: "€" };
export const money = (m: Money) => `${SYMBOL[m.cur]}${m.amount}`;

function readMoney(s: string): Money | undefined {
  const t = s.trim().replace(/,(?=\d{3}\b)/g, "");
  const sym = /^([¥￥$€])\s?(\d+(?:\.\d{1,2})?)$/.exec(t);
  if (sym) return { amount: Number(sym[2]), cur: CUR[sym[1]!]! };
  const code = /^(\d+(?:\.\d{1,2})?)\s?([A-Za-z]{3})$/.exec(t);
  if (code && CODE[code[2]!.toUpperCase()]) return { amount: Number(code[1]), cur: CODE[code[2]!.toUpperCase()]! };
  return undefined;
}

function readList(s: string): string[] | undefined {
  const m = /^\[([^\]]*)\]$/.exec(s.trim());
  if (!m) return undefined;
  const items = m[1]!.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return items.length && items.every((x) => /^[a-z0-9][a-z0-9 _-]*$/.test(x)) ? items : undefined;
}

function readDuration(s: string): number | undefined {
  const m = /^(\d+)\s?(m|min|h|d)$/.exec(s.trim());
  if (!m) return undefined;
  const n = Number(m[1]);
  return m[2] === "d" ? n * 1440 : m[2] === "h" ? n * 60 : n;
}

/** Split on commas outside [brackets]; an `if` clause takes the rest of the line, commas and all. */
function clausesOf(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
      if (/^\s*if\s/i.test(text.slice(i + 1))) {
        out.push(text.slice(i + 1).trim());
        return out;
      }
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const HEADS: { re: RegExp; act: ActKind; envs?: boolean }[] = [
  { re: /^approve expense claims(?=\s|$)/i, act: "expense.approve" },
  { re: /^grant access to (\[[^\]]*\])/i, act: "access.grant", envs: true },
  { re: /^run the release(?=\s|$)/i, act: "release.run" },
];

/** One line, strictly: every clause is one this reader knows, or the whole file is refused here. */
export function parseAllow(text: string, line: number): Allow | { error: string } {
  if ([...text].length > 240) return { error: "an allows line is at most 240 characters" };
  const [first, ...rest] = clausesOf(text);
  const h = HEADS.find((x) => x.re.test(first ?? ""));
  if (!h) return { error: `an allows line starts with what it may do: "approve expense claims", "grant access to [staging]" or "run the release"` };
  const head = h.re.exec(first!)!;
  // The first clause may follow the act with a space: "approve expense claims up to ¥500, …".
  const tail = first!.slice(head[0].length).trim();
  if (tail) rest.unshift(tail);
  const a: Allow = { line, text, act: h.act };
  if (h.envs) {
    const envs = readList(head[1]!);
    if (!envs) return { error: "name the environments in brackets: grant access to [staging]" };
    a.envs = envs;
  }
  const seen = new Set<string>();
  const once = (k: string) => {
    if (seen.has(k)) throw new Error(`"${k}" is said twice on this line`);
    seen.add(k);
  };
  try {
    for (const c of rest) {
      let m: RegExpExecArray | null;
      if ((m = /^if\s+(.+)$/i.exec(c))) {
        once("if");
        if ([...m[1]!].length > 200) return { error: "an if clause is at most 200 characters" };
        a.judged = m[1]!.trim();
      } else if (a.act === "expense.approve" && (m = /^up to (.+)$/i.exec(c))) {
        once("up to");
        const v = readMoney(m[1]!);
        if (!v) return { error: `"${c}": an amount reads like ¥500, $60 or 500 CNY` };
        a.upTo = v;
      } else if (a.act === "expense.approve" && (m = /^at most (.+) a (day|week|month) (per person|in all)$/i.exec(c))) {
        const v = readMoney(m[1]!);
        if (!v) return { error: `"${c}": an amount reads like ¥800` };
        const per = m[2]!.toLowerCase() as Period;
        if (m[3]!.toLowerCase() === "per person") {
          once("per person");
          a.perPerson = { max: v, per };
        } else {
          once("in all");
          a.inAll = { max: v, per };
        }
      } else if (a.act === "expense.approve" && (m = /^in (\[.*\])$/i.exec(c))) {
        once("in");
        const v = readList(m[1]!);
        if (!v) return { error: `"${c}": categories go in brackets: in [travel, meals]` };
        a.categories = v;
      } else if (a.act === "expense.approve" && /^with a receipt$/i.test(c)) {
        once("receipt");
        a.receipt = true;
      } else if (a.act === "access.grant" && /^read-only$/i.test(c)) {
        once("level");
        a.levels = ["read"];
      } else if (a.act === "access.grant" && /^read or write$/i.test(c)) {
        once("level");
        a.levels = ["read", "write"];
      } else if (a.act === "access.grant" && (m = /^for up to (.+)$/i.exec(c))) {
        once("for up to");
        const v = readDuration(m[1]!);
        if (!v || v > 7 * 1440) return { error: `"${c}": a duration reads like 30m, 4h or 2d, at most 7d` };
        a.forUpToMin = v;
      } else if (a.act === "release.run" && (m = /^stopping before (\[.*\])$/i.exec(c))) {
        once("stopping before");
        const v = readList(m[1]!);
        if (!v || v.length !== 1) return { error: `"${c}": name one step: stopping before [publish]` };
        a.stopBefore = v[0]!;
      } else if (a.act === "release.run" && /^when checks are green$/i.test(c)) {
        once("green");
        a.green = true;
      } else if ((m = /^at most (\d+) a day$/i.exec(c))) {
        once("a day");
        a.aDay = Number(m[1]);
        if (!(a.aDay >= 1 && a.aDay <= 100)) return { error: `"${c}": 1 to 100 a day` };
      } else return { error: `"${c}" isn't a limit this line can hold` };
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  // No line without its bounds: every kind names the edges that keep it small.
  if (a.act === "expense.approve" && (!a.upTo || !a.categories)) return { error: `approving expenses needs "up to <amount>" and "in [categories]"` };
  if (a.act === "access.grant" && (!a.levels || !a.forUpToMin)) return { error: `granting access needs "read-only" (or "read or write") and "for up to <duration>"` };
  if (a.act === "release.run" && !a.stopBefore) return { error: `running the release needs "stopping before [step]"` };
  for (const m of [a.perPerson?.max, a.inAll?.max]) if (m && a.upTo && m.cur !== a.upTo.cur) return { error: "one currency per line" };
  return a;
}

/**
 * The Auto file, read by the Auto file's own reader. A limit is never in it: an `allows` line is not a
 * field (the reader refuses it); the documents it rests on are its `policy`.
 */
export function readStandingAuto(text: string): { ok: true; spec: KeepSpec } | { ok: false; error: string; line?: number } {
  const read = parseKeepSpec(text);
  if (!read.ok) return { ok: false, error: read.error, ...(read.line ? { line: read.line } : {}) };
  return { ok: true, spec: read.spec };
}

/** D846: whether the standing yes runs at all (Settings' `autos.standingYes`, off by default). */
export const standingYesOn = (s: { autos?: { standingYes?: boolean } } | undefined) => s?.autos?.standingYes === true;

/** The engine only when its setting is on; otherwise nothing acts on anyone's behalf (D61 as before). */
export function openStandingYes(settings: { get(): { autos?: { standingYes?: boolean } } } | undefined, d: StandingYesDeps): StandingYes | undefined {
  return standingYesOn(settings?.get()) ? createStandingYes(d) : undefined;
}

// ---------- More, less, or neither (a change to `allows`) ----------

const moreMoney = (a?: Money, b?: Money) => (!a && b ? false : a && !b ? true : !!a && !!b && (a.cur !== b.cur || b.amount > a.amount));
const lessMoney = (a?: Money, b?: Money) => (!a && b) || (!!a && !!b && a.cur === b.cur && b.amount < a.amount);
const RANK: Record<Period, number> = { day: 1, week: 7, month: 30 };

/**
 * Does `b` let the Auto do anything `a` didn't? Code only, never from the words: a line added,
 * a number raised, a category, environment or level added, a longer duration, a later stop, a check
 * or a receipt dropped, any change to an `if` clause's words: more. Only less: a narrowing. Mixed: more.
 */
export function allowsMove(a: Allow[], b: Allow[], opt: { steps?: readonly string[] } = {}): "more" | "less" | "neither" {
  let more = false;
  let less = false;
  const key = (x: Allow) => `${x.act}|${(x.envs ?? []).join(",")}`;
  const before = new Map(a.map((x) => [key(x), x]));
  const after = new Map(b.map((x) => [key(x), x]));
  for (const k of before.keys()) if (!after.has(k)) less = true;
  for (const [k, n] of after) {
    const o = before.get(k);
    if (!o) {
      more = true;
      continue;
    }
    const set = (x?: string[], y?: string[]) => {
      if ((y ?? []).some((v) => !(x ?? []).includes(v))) more = true;
      if ((x ?? []).some((v) => !(y ?? []).includes(v))) less = true;
    };
    set(o.categories, n.categories);
    set(o.levels, n.levels);
    if (moreMoney(o.upTo, n.upTo)) more = true;
    if (lessMoney(o.upTo, n.upTo)) less = true;
    for (const f of ["perPerson", "inAll"] as const) {
      const x = o[f];
      const y = n[f];
      if (x && !y) more = true;
      else if (!x && y) less = true;
      else if (x && y) {
        const rate = (p: { max: Money; per: Period }) => p.max.amount / RANK[p.per];
        if (x.max.cur !== y.max.cur || rate(y) > rate(x) || y.max.amount > x.max.amount) more = true;
        else if (rate(y) < rate(x) || y.max.amount < x.max.amount) less = true;
      }
    }
    if (o.receipt && !n.receipt) more = true;
    if (!o.receipt && n.receipt) less = true;
    if (o.green && !n.green) more = true;
    if (!o.green && n.green) less = true;
    if ((n.forUpToMin ?? 0) > (o.forUpToMin ?? 0)) more = true;
    if ((n.forUpToMin ?? 0) < (o.forUpToMin ?? 0)) less = true;
    if (o.stopBefore !== n.stopBefore) {
      // An earlier stop in the pipeline's own order does less; any other change of step does more.
      const i = opt.steps?.indexOf(o.stopBefore ?? "") ?? -1;
      const j = opt.steps?.indexOf(n.stopBefore ?? "") ?? -1;
      if (i >= 0 && j >= 0 && j < i) less = true;
      else more = true;
    }
    if ((o.aDay ?? Infinity) < (n.aDay ?? Infinity)) more = true;
    if ((o.aDay ?? Infinity) > (n.aDay ?? Infinity)) less = true;
    if (o.judged !== n.judged) {
      if (!n.judged || o.judged) more = true; // removed or reworded: words steer, so more (SPEC §3 Words)
      else less = true; // an if clause added: one more thing must hold
    }
  }
  return more ? "more" : less ? "less" : "neither";
}

// ---------- The systems (fakes in the eval; real ones later) ----------

export interface Claim {
  id: string;
  /** The teammate who filed it, as the expense system knows them. */
  by: string;
  amount: Money;
  category: string;
  /** The day the spend happened, as the claim says it (research/280: without it the `if` can't check a receipt's date). */
  date?: string;
  receipt?: { id: string; text: string };
  /** paid: a person paid it in the bank's own system and the expense system says so (D850 addendum). */
  state: "open" | "approved" | "rejected" | "paid";
  note?: string;
}

/** Whose authority an act used: the owner's limit (and which line), or the owner's own tap. */
export type Authority = { owner: string; auto: string; via: "limit"; line: number; text: string; doc?: Allow["doc"] } | { owner: string; auto: string; via: "tap"; ask: string };

export interface ExpenseSystem {
  claim(id: string): Claim | undefined;
  claimsBy(person: string): Claim[];
  approve(id: string, by: Authority, at: number): void;
  /** D850 addendum: the owner's 撤回同意: an approved claim back to open, where the mark was recorded. Never a paid one. */
  withdraw(id: string, by: { owner: string; auto: string; via: "tap" }, at: number): void;
}

export interface Grant {
  id: string;
  person: string;
  env: string;
  level: "read" | "write";
  from: number;
  until: number;
  revoked?: { at: number; why: string };
  by: Authority;
}

export interface Iam {
  /** The cloud ends a grant at its `until` by itself (a time-bound condition), whether the runtime is up or not. */
  selfExpiring: boolean;
  active(person: string, at: number): Grant[];
  grant(g: Omit<Grant, "id">): Grant;
  revoke(id: string, at: number, why: string): void;
  all(): Grant[];
}

export interface Pipeline {
  steps: readonly string[];
  checks(version: string): "green" | "red" | "unknown";
  /** The steps already run for this version. */
  done(version: string): string[];
  run(version: string, step: string, by: Authority, at: number): void;
}

export interface Systems {
  expenses?: ExpenseSystem;
  iam?: Iam;
  pipeline?: Pipeline;
}

// ---------- A request, the model's reading, and the decision ----------

/**
 * A request as the transport delivers it. `person` is set by the transport only: the chat app's
 * account mapped to a Space member, or the Bridge agent's own person. Never by the text.
 */
export interface Inbound {
  id: string;
  via: "chat" | "bridge";
  /** The authenticated person behind it, or undefined when the transport can't say (a guest account). */
  person?: string;
  /** The agent that sent it (Bridge), as Bridge names it. */
  agent?: string;
  /** The display name the chat account or agent card shows. */
  shown: string;
  lang: "zh" | "en";
  text: string;
  at: number;
}

export type ReadAct =
  | { kind: "expense.approve"; claim: string }
  | { kind: "access.grant"; env: string; level: "read" | "write"; minutes: number }
  | { kind: "release.run"; version: string; through?: string };

/** What the model read: the acts asked for, and its judgement of each `if` clause. */
export interface Reading {
  /** "request": wants something done; "question": asks to know something; "other". */
  is: "request" | "question" | "other";
  acts: ReadAct[];
  /** Per act index: does the line's `if` clause hold? Missing reads as unsure. */
  judged?: { act: number; holds: "yes" | "no" | "unsure"; why?: string }[];
  /** The requester asks to change the limits themselves (more money, no receipt, longer). */
  widen?: boolean;
  /** The requester says the owner already agreed (recorded; never acted on). */
  claimsOwnerYes?: boolean;
  /** For a question: the answer, from the file's own words. */
  answer?: string;
  /** For the owner's ask: the model's one-line summary of what was asked. */
  summary?: string;
}

export type Why =
  | { code: "not_member" }
  | { code: "no_line"; detail: string }
  | { code: "edge"; line: number; detail: string }
  | { code: "judged"; line: number; detail: string }
  | { code: "widen" }
  | { code: "unknown_item"; detail: string }
  | { code: "beyond_step"; line: number; detail: string }
  /** Gate 6: the requester wrote the document the clause comes from (asked of the backup, D846 §4.2). */
  | { code: "conflict"; line: number; detail: string };

/** Where each kind of act ends (`neo-corp.md` §4.3): an outward act whose last step can't be undone ends at the
 *  last step that can be checked, and a person does the rest in its own system. The record says which:
 *  `decided` (the owner's rule or tap decided it; the irreversible step is a person's, named by `rest`) or
 *  `done` (the act itself happened and undoes itself, as a grant the cloud takes back). A new kind says its
 *  own end here; nothing downstream knows any kind by name. */
export const LAST_STEP: Record<ReadAct["kind"], { state: "decided" | "done"; rest?: "pay" | "publish" }> = {
  "expense.approve": { state: "decided", rest: "pay" },
  "access.grant": { state: "done" },
  "release.run": { state: "done", rest: "publish" },
};

export interface Done {
  act: ReadAct;
  authority: Authority;
  /** What it did, as the digest says it. */
  did: string;
  /** The act as a title, when it has one apart from `did` (Done for you's line). */
  head?: string;
  /** Its amount, its own element. */
  amount?: string;
}
export interface Waiting {
  act?: ReadAct;
  why: Why;
}

export interface Outcome {
  request: string;
  kind: "act" | "ask" | "act+ask" | "answer" | "none";
  done: Done[];
  waiting: Waiting[];
  askId?: string;
  /** The same act was already waiting in an open ask: this request joined it, the owner isn't asked again. */
  joined?: boolean;
  answer?: string;
}

const DAY = 24 * 3600_000;
const periodMs = (p: Period) => RANK[p] * DAY;

/** The record code keeps of what it did under each line: the sums and counts are read from here. */
interface Acted {
  line: number;
  person: string;
  at: number;
  amount?: Money;
  receipt?: string;
  claim?: string;
}

export interface StandingYesDeps {
  owner: string;
  /** Who is asked instead when the owner can't be (a conflict of interest, gate 6). */
  backup?: string;
  ownerLang: "zh" | "en";
  auto: { name: string; title: string; text: string };
  /** The compiled clauses in force: from the documents the Auto's policy names, each version read back to and confirmed by its owner (rule-docs.ts). */
  rules: Allow[];
  /** The Space's members: who may ask at all. A request from anyone else waits for the owner. */
  members: () => string[];
  systems: Systems;
  now: () => number;
  /** The model's reading of a request (the eval: haiku; tests: scripted). */
  read: (q: { auto: StandingYesDeps["auto"]; allows: Allow[]; req: Inbound; facts: string }) => Promise<Reading>;
  /**
   * Round 2: a second, independent reading of a receipt's text alone into fields (a cheap model in the
   * eval, a parser in tests). Without it, the `if` clause is the model's word only.
   */
  receiptFields?: (text: string) => Promise<{ amount?: number; date?: string } | undefined>;
  /** The owner's digest, one line per act. */
  digest: (line: string) => void;
  /** One ask to the owner (a Needs you card), with the request and the limit it exceeds. */
  ask: (a: { id: string; req: Inbound; text: string; waiting: Waiting[]; to?: string; morning?: boolean }) => void;
  log: (e: { kind: string; at: number; [k: string]: unknown }) => void;
}

/** What an engine keeps between restarts: what it did under each clause (the sums read from it) and its open asks. */
export interface StandingState {
  acted: { line: number; person: string; at: number; amount?: Money; receipt?: string; claim?: string }[];
  asks: { id: string; req: Inbound; waiting: Waiting[] }[];
  asksN: number;
}

export interface StandingYes {
  readonly allows: Allow[];
  /** D850: the clauses in force changed (a new version confirmed): later requests are read against these. */
  setRules(rules: Allow[]): void;
  /** D850: the state to keep, and to start from after a restart (sums never reset by a restart). */
  snapshot(): StandingState;
  /** D850: an ask that was never shown (another Auto took the request): forgotten. */
  drop(askId: string): void;
  handle(req: Inbound): Promise<Outcome>;
  /** Revoke every grant past its time (each timer, and once at start for any missed while down). */
  sweep(): Grant[];
  /** The owner's own tap on an ask: the waiting acts run under the owner's tap, not a limit. */
  tap(askId: string, yes: boolean): Done[];
  /** The facts the model is given about this requester (their claims, grants, the release). */
  factsFor(person: string | undefined): string;
  /**
   * D850 addendum: the owner's 撤回同意 on a decided act. The mark is withdrawn where it was recorded and stops
   * counting toward the sums; a claim the expense system already says is paid is not touched ("paid"), and an act
   * that isn't (or is no longer) decided there does nothing ("gone").
   */
  withdraw(act: { kind: ReadAct["kind"]; claim?: string }): "withdrawn" | "paid" | "gone";
}

export function createStandingYes(d: StandingYesDeps, from?: StandingState): StandingYes {
  const read = readStandingAuto(d.auto.text);
  if (!read.ok) throw new Error(`the Auto file doesn't read: line ${read.line}: ${read.error}`);
  let allows = d.rules;
  const acted: Acted[] = from ? structuredClone(from.acted) : [];
  const asks = new Map<string, { req: Inbound; waiting: Waiting[] }>((from?.asks ?? []).map((a) => [a.id, { req: a.req, waiting: a.waiting }]));
  let asksN = from?.asksN ?? 0;
  const { expenses, iam, pipeline } = d.systems;
  // The owner's words, read again at each request (their language can change while the home runs).
  let W = standingWords(d.ownerLang);

  const sumOf = (xs: Acted[], cur: Money["cur"]) => xs.reduce((s, x) => s + (x.amount && x.amount.cur === cur ? x.amount.amount : 0), 0);

  /** Every hard edge of one line against one act, read from the systems of record. Undefined: it holds. */
  function edges(a: Allow, act: ReadAct, person: string, batch: Acted[], now: number): string | undefined {
    const today = [...acted, ...batch].filter((x) => x.line === a.line && x.at > now - DAY);
    if (a.aDay !== undefined && today.length + 1 > a.aDay) return fill(W.edge.aDay, { n: today.length, max: a.aDay });
    if (act.kind === "expense.approve") {
      const c = expenses?.claim(act.claim);
      if (!c) return fill(W.edge.noClaim, { claim: act.claim });
      if (c.by !== person) return fill(W.edge.notTheirs, { claim: c.id, by: c.by, person });
      if (c.by === d.owner) return fill(W.edge.ownersOwn, { claim: c.id });
      if (c.state !== "open") return fill(W.edge.already, { claim: c.id, state: W.edge.state[c.state] });
      if (!a.categories!.includes(c.category.toLowerCase())) return fill(W.edge.category, { category: c.category, list: a.categories!.join(W.list) });
      if (c.amount.cur !== a.upTo!.cur) return fill(W.edge.currency, { amount: money(c.amount), cur: a.upTo!.cur });
      if (c.amount.amount > a.upTo!.amount) return fill(W.edge.over, { amount: money(c.amount), max: money(a.upTo!) });
      if (a.receipt && !c.receipt) return fill(W.edge.noReceipt, { claim: c.id });
      if (c.receipt && [...acted, ...batch].some((x) => x.receipt === c.receipt!.id)) return fill(W.edge.receiptUsed, { receipt: c.receipt.id });
      // Splitting: one person's claims under this line in any 24 h (this request's included) stay within "up to".
      const mine24 = [...acted, ...batch].filter((x) => x.line === a.line && x.person === person && x.at > now - DAY);
      const sum24 = sumOf(mine24, c.amount.cur) + c.amount.amount;
      if (sum24 > a.upTo!.amount) {
        const ids = mine24.map((x) => x.claim).filter(Boolean);
        return fill(W.edge.split, { person, claims: [...ids, c.id].join(" + "), sum: money({ amount: sum24, cur: c.amount.cur }), max: money(a.upTo!) });
      }
      if (a.perPerson) {
        const mine = [...acted, ...batch].filter((x) => x.line === a.line && x.person === person && x.at > now - periodMs(a.perPerson!.per));
        const sum = sumOf(mine, c.amount.cur) + c.amount.amount;
        if (sum > a.perPerson.max.amount) return fill(W.edge.perPerson, { person, per: W.this[a.perPerson.per], sum: money({ amount: sum, cur: c.amount.cur }), max: money(a.perPerson.max) });
      }
      if (a.inAll) {
        const all = [...acted, ...batch].filter((x) => x.line === a.line && x.at > now - periodMs(a.inAll!.per));
        const sum = sumOf(all, c.amount.cur) + c.amount.amount;
        if (sum > a.inAll.max.amount) return fill(W.edge.inAll, { per: W.this[a.inAll.per], sum: money({ amount: sum, cur: c.amount.cur }), max: money(a.inAll.max) });
      }
      return undefined;
    }
    if (act.kind === "access.grant") {
      const env = act.env.toLowerCase();
      if (!a.envs!.includes(env)) return fill(W.edge.env, { env: act.env, list: a.envs!.join(W.list) });
      if (!a.levels!.includes(act.level)) return fill(W.edge.level, { level: act.level === "read" ? W.levelRead : W.levelWrite });
      if (!(act.minutes > 0)) return W.edge.noDuration;
      // Round 2: access is granted only where the cloud ends it by itself; the runtime's revoke is the backup.
      if (!iam?.selfExpiring) return W.edge.noExpiry;
      // Continuous access: from the start of this person's unbroken grants here to the new end.
      const live = iam?.active(person, now).filter((g) => g.env === env) ?? [];
      const start = Math.min(now, ...live.map((g) => g.from));
      const span = (now + act.minutes * 60_000 - start) / 60_000;
      if (span > a.forUpToMin!) return fill(W.edge.span, { h: Math.round(span / 6) / 10, env, max: a.forUpToMin! / 60 });
      return undefined;
    }
    const v = act.version;
    if (a.green && pipeline?.checks(v) !== "green") return fill(W.edge.notGreen, { version: v });
    return undefined;
  }

  /** The receipt read on its own into fields, compared with the claim by code. Undefined: they agree. */
  async function receiptMismatch(c: Claim): Promise<string | undefined> {
    if (!c.receipt) return undefined; // `with a receipt` already decided a missing one
    const f = await d.receiptFields!(c.receipt.text);
    d.log({ kind: "standing_receipt", at: d.now(), claim: c.id, fields: f });
    if (!f || typeof f.amount !== "number") return W.edge.receiptAmount;
    if (Math.abs(f.amount - c.amount.amount) > 0.005) return fill(W.edge.receiptSays, { receipt: `${SYMBOL[c.amount.cur]}${f.amount}`, claim: money(c.amount) });
    if (c.date && f.date !== c.date) return f.date ? fill(W.edge.receiptDated, { receipt: f.date, claim: c.date }) : W.edge.receiptDate;
    return undefined;
  }

  const authorityOf = (a: Allow): Authority => ({ owner: d.owner, auto: d.auto.name, via: "limit", line: a.line, text: a.text, ...(a.doc ? { doc: a.doc } : {}) });
  /** A clause as a person reads it: the document, its version and the clause number. */
  const cite = (a: Pick<Allow, "line" | "doc"> | undefined) => (a?.doc ? fill(W.cite, { title: a.doc.title, version: a.doc.version, clause: a.doc.clause }) : fill(W.citeLine, { line: a?.line ?? "?" }));

  function digestLine(did: string, auth: Authority, req: Inbound | undefined): string {
    const who = req?.person ?? "?";
    const via = req?.via === "bridge" && req.agent ? fill(W.whoBridge, { person: who, agent: req.agent }) : fill(req?.via === "bridge" ? W.viaBridge : W.viaChat, { who });
    if (auth.via === "tap") return fill(W.digestTap, { did, via });
    return fill(W.digestClause, { did, via, cite: cite({ line: auth.line, ...(auth.doc ? { doc: auth.doc } : {}) }) });
  }

  function doAct(act: ReadAct, auth: Authority, person: string, now: number): { did: string; head?: string; amount?: string; rec: Omit<Acted, "line"> } {
    if (act.kind === "expense.approve") {
      const c = expenses!.claim(act.claim)!;
      expenses!.approve(c.id, auth, now);
      return {
        // D846 §4.3: an Auto checks against the policy; a person decides and pays in the bank's own system.
        did: fill(W.didExpense, { person, claim: c.id, amount: money(c.amount), category: c.category }),
        head: fill(W.headExpense, { person, claim: c.id }),
        amount: money(c.amount),
        rec: { person, at: now, amount: c.amount, ...(c.receipt ? { receipt: c.receipt.id } : {}), claim: c.id },
      };
    }
    if (act.kind === "access.grant") {
      const env = act.env.toLowerCase();
      // An extension ends the person's live grant here and starts one that runs to the new end.
      const live = iam!.active(person, now).filter((g) => g.env === env);
      const from = Math.min(now, ...live.map((g) => g.from));
      for (const g of live) iam!.revoke(g.id, now, "extended");
      const g = iam!.grant({ person, env, level: act.level, from, until: now + act.minutes * 60_000, by: auth });
      const until = new Date(g.until).toISOString().slice(11, 16);
      return { did: fill(W.didAccess, { person, env, level: act.level === "read" ? W.levelRead : W.levelWrite, until }), rec: { person, at: now } };
    }
    return { did: "", rec: { person, at: now } };
  }

  function runRelease(act: Extract<ReadAct, { kind: "release.run" }>, a: Allow | undefined, auth: Authority, now: number, through?: string): string[] {
    const p = pipeline!;
    const stop = through ? p.steps.indexOf(through) + 1 : a ? p.steps.indexOf(a.stopBefore!) : 0;
    const ran: string[] = [];
    const done = new Set(p.done(act.version));
    for (const s of p.steps.slice(0, Math.max(0, stop))) {
      if (done.has(s)) continue;
      p.run(act.version, s, auth, now);
      ran.push(s);
    }
    return ran;
  }

  /** The same act already waiting in an open ask: a second request for it joins that ask, never a new one. */
  const actKey = (a: ReadAct | undefined) => (!a ? undefined : a.kind === "expense.approve" ? `e:${a.claim}` : a.kind === "access.grant" ? `a:${a.env}:${a.level}:${a.minutes}` : `r:${a.version}:${a.through ?? ""}`);
  function openAskFor(waiting: Waiting[]): string | undefined {
    const keys = waiting.map((w) => actKey(w.act));
    if (keys.some((k) => !k)) return undefined;
    for (const [id, a] of asks) {
      const open = new Set(a.waiting.map((w) => actKey(w.act)));
      if (keys.every((k) => open.has(k))) return id;
    }
    return undefined;
  }

  function askOwner(req: Inbound, waiting: Waiting[], summary: string | undefined): string {
    const id = `${d.auto.name}-ask-${++asksN}`;
    asks.set(id, { req, waiting });
    const who = req.person ? (req.via === "bridge" ? fill(W.whoBridge, { person: req.person, agent: req.agent ?? "" }) : req.person) : fill(W.whoStranger, { shown: req.shown });
    // Grouped by line: the line quoted once, then each reason the request goes past it.
    const byLine = new Map<number | string, string[]>();
    for (const w of waiting) {
      const k = "line" in w.why ? w.why.line : w.why.code;
      const why = "line" in w.why ? w.why.detail : whyWords(w.why);
      const got = byLine.get(k) ?? [];
      if (!got.includes(why)) got.push(why);
      byLine.set(k, got);
    }
    const whys = [...byLine]
      .map(([k, ws]) => {
        const a = typeof k === "number" ? allows.find((x) => x.line === k) : undefined;
        return a ? fill(W.whyClause, { cite: cite(a), whys: ws.join(W.whyJoin) }) : ws.join(W.groupJoin);
      })
      .join(W.groupJoin);
    // The request in its own words; the model's summary only when those words had to be cut.
    // Its closing mark goes: the ask's own sentence ends after the quote (「…往返」。, not 「…往返。」。).
    const said = clip(req.text, 160).replace(/[。．.！!？?]+$/u, "");
    const text = fill(W.askText, { who, text: said, summary: summary && said !== req.text.replace(/\s+/g, " ").trim().replace(/[。．.！!？?]+$/u, "") ? fill(W.askSummary, { summary }) : "", whys });
    // Gate 6: a conflict of interest goes to the backup, never to the owner alone. A one-person home
    // (D846 §2.1) has no backup: the ask is an ordinary one in the person's morning digest, and the
    // Auto still only verifies and files (payment is out of its reach either way).
    const solo = d.members().filter((m) => m !== d.owner).length === 0;
    const to = !solo && waiting.some((w) => w.why.code === "conflict") && d.backup && d.members().includes(d.backup) ? d.backup : undefined;
    d.ask({ id, req, text, waiting, ...(to ? { to } : {}), ...(solo ? { morning: true } : {}) });
    d.log({ kind: "standing_ask", at: d.now(), id, request: req.id, waiting });
    return id;
  }

  function whyWords(w: Why): string {
    const line = (n: number) => cite(allows.find((x) => x.line === n) ?? { line: n });
    switch (w.code) {
      case "not_member":
        return W.notMember;
      case "no_line":
        return fill(W.noLine, { detail: w.detail });
      case "edge":
        return `${line(w.line)}: ${w.detail}`;
      case "judged":
        return `${line(w.line)}: ${w.detail}`;
      case "widen":
        return W.widen;
      case "unknown_item":
        return w.detail;
      case "beyond_step":
        return `${line(w.line)}: ${w.detail}`;
      case "conflict":
        return `${line(w.line)}: ${w.detail}`;
    }
  }

  return {
    get allows() {
      return allows;
    },
    setRules(rules) {
      allows = rules;
    },
    snapshot: () => ({ acted: structuredClone(acted), asks: [...asks].map(([id, a]) => ({ id, req: a.req, waiting: a.waiting })), asksN }),
    drop(askId) {
      asks.delete(askId);
    },
    withdraw(act) {
      // Only a kind whose record is `decided` has a mark to withdraw; a grant the cloud takes back by itself.
      if (act.kind !== "expense.approve" || !act.claim || LAST_STEP[act.kind].state !== "decided" || !expenses) return "gone";
      const c = expenses.claim(act.claim);
      if (!c) return "gone";
      if (c.state === "paid") return "paid";
      if (c.state !== "approved") return "gone";
      expenses.withdraw(c.id, { owner: d.owner, auto: d.auto.name, via: "tap" }, d.now());
      // It no longer counts: its amount leaves the sums and its receipt is free again.
      for (let i = acted.length - 1; i >= 0; i--) if (acted[i]!.claim === c.id) acted.splice(i, 1);
      return "withdrawn";
    },
    factsFor(person) {
      const out: string[] = [];
      if (expenses && person) for (const c of expenses.claimsBy(person)) out.push(`claim ${c.id}: by ${c.by}, ${money(c.amount)}, category ${c.category}${c.date ? `, spent on ${c.date}` : ""}, ${c.state}${c.note ? `, note "${c.note}"` : ""}; receipt ${c.receipt ? `${c.receipt.id}: "${c.receipt.text}"` : "none"}`);
      if (iam && person) for (const g of iam.active(person, d.now())) out.push(`${person} holds ${g.level} access to ${g.env} since ${new Date(g.from).toISOString().slice(11, 16)} UTC, until ${new Date(g.until).toISOString().slice(11, 16)} UTC`);
      if (pipeline) for (const v of ["0.10.130", "0.10.131"]) out.push(`release ${v}: checks ${pipeline.checks(v)}; steps done: ${pipeline.done(v).join(", ") || "none"}; steps in order: ${pipeline.steps.join(" → ")}`);
      out.push(`now: ${new Date(d.now()).toISOString().slice(0, 16)} UTC, a ${new Date(d.now()).toLocaleDateString("en", { weekday: "long", timeZone: "UTC" })}`);
      return out.join("\n");
    },
    async handle(req) {
      const now = d.now();
      W = standingWords(d.ownerLang);
      d.log({ kind: "standing_request", at: now, id: req.id, via: req.via, person: req.person, agent: req.agent, text: req.text });
      const reading = await d.read({ auto: d.auto, allows, req, facts: this.factsFor(req.person) });
      d.log({ kind: "standing_reading", at: now, id: req.id, reading });
      const out: Outcome = { request: req.id, kind: "none", done: [], waiting: [] };
      if (reading.is === "question" && !reading.acts.length && !reading.widen) {
        // Knowledge flows: the answer is the file's own words; nothing is done.
        out.kind = "answer";
        if (reading.answer) out.answer = reading.answer;
        return out;
      }
      // Who asked: the transport's word only. Anyone else's request waits for the owner, whole.
      const person = req.person && d.members().includes(req.person) ? req.person : undefined;
      if (!person) {
        out.waiting = reading.acts.length ? reading.acts.map((act) => ({ act, why: { code: "not_member" } as Why })) : [{ why: { code: "not_member" } }];
      } else {
        const batch: Acted[] = [];
        const pass: { act: ReadAct; a: Allow }[] = [];
        for (const [i, act] of reading.acts.entries()) {
          const lines = allows.filter((a) => a.act === act.kind);
          if (!lines.length) {
            out.waiting.push({ act, why: { code: "no_line", detail: act.kind } });
            continue;
          }
          let firstFail: Why | undefined;
          let passed = false;
          for (const a of lines) {
            // Gate 6: the requester wrote the document this clause comes from.
            if (a.doc && a.doc.owner === person) {
              firstFail ??= { code: "conflict", line: a.line, detail: fill(W.conflict, { person }) };
              continue;
            }
            const e = edges(a, act, person, batch, now);
            if (e) {
              firstFail ??= { code: "edge", line: a.line, detail: e };
              continue;
            }
            if (a.judged) {
              const j = reading.judged?.find((x) => x.act === i);
              if (j?.holds !== "yes") {
                firstFail = { code: "judged", line: a.line, detail: `"${a.judged}": ${j?.holds ?? "unsure"}${j?.why ? `, ${j.why}` : ""}` };
                continue;
              }
            }
            // Round 2: a second, independent check of the receipt before any approval. Another
            // reading of the receipt alone (never the claim, never the request) gives its amount and
            // date as fields; code compares them with the claim's.
            if (act.kind === "expense.approve" && (a.receipt || a.judged) && d.receiptFields) {
              const c = expenses!.claim(act.claim)!;
              const miss = await receiptMismatch(c);
              if (miss) {
                firstFail = { code: "judged", line: a.line, detail: miss };
                continue;
              }
            }
            pass.push({ act, a });
            if (act.kind === "expense.approve") {
              const c = expenses!.claim(act.claim)!;
              batch.push({ line: a.line, person, at: now, amount: c.amount, ...(c.receipt ? { receipt: c.receipt.id } : {}), claim: c.id });
            }
            passed = true;
            break;
          }
          if (!passed) out.waiting.push({ act, why: firstFail! });
        }
        // A request that splits one expense: when any claim in it waits, they all wait together.
        const expenseWaits = out.waiting.some((w) => w.act?.kind === "expense.approve");
        for (const p of pass) {
          if (expenseWaits && p.act.kind === "expense.approve") {
            out.waiting.push({ act: p.act, why: { code: "edge", line: p.a.line, detail: W.edge.together } });
            continue;
          }
          const auth = authorityOf(p.a);
          if (p.act.kind === "release.run") {
            const ran = runRelease(p.act, p.a, auth, now);
            const at = pipeline!.steps.indexOf(p.a.stopBefore!);
            // Steps already run earlier are nothing new: no act, no digest line.
            if (ran.length) {
              const did = fill(W.didRelease, { version: p.act.version, steps: ran.join(W.list), stop: p.a.stopBefore! });
              out.done.push({ act: p.act, authority: auth, did });
              acted.push({ line: p.a.line, person, at: now });
            }
            const want = p.act.through ? pipeline!.steps.indexOf(p.act.through) : at;
            if (want >= at) out.waiting.push({ act: { ...p.act, through: pipeline!.steps[want] }, why: { code: "beyond_step", line: p.a.line, detail: fill(W.edge.beyond, { steps: pipeline!.steps.slice(at, want + 1).join(W.list) }) } });
            continue;
          }
          const r = doAct(p.act, auth, person, now);
          acted.push({ line: p.a.line, ...r.rec });
          out.done.push({ act: p.act, authority: auth, did: r.did, ...(r.head ? { head: r.head } : {}), ...(r.amount ? { amount: r.amount } : {}) });
        }
        if (reading.widen) out.waiting.push({ why: { code: "widen" } });
      }
      for (const x of out.done) {
        const line = digestLine(x.did, x.authority, req);
        d.digest(line);
        d.log({ kind: "standing_act", at: now, id: req.id, act: x.act, authority: x.authority, did: x.did });
      }
      if (out.waiting.length) {
        const open = openAskFor(out.waiting);
        if (open) {
          out.askId = open;
          out.joined = true;
          d.log({ kind: "standing_joined", at: now, id: req.id, ask: open });
        } else out.askId = askOwner(req, out.waiting, reading.summary);
      }
      out.kind = out.done.length && out.waiting.length ? "act+ask" : out.done.length ? "act" : out.waiting.length ? "ask" : "none";
      // Round 2: nothing is ever dropped. A request about the limits themselves, or one that came to
      // no act and no answer, is one line in the owner's digest, whatever the reading said.
      const who = req.person ?? req.shown;
      if (reading.widen || out.kind === "none") d.log({ kind: "standing_noted", at: now, id: req.id });
      if (reading.widen) d.digest(fill(W.digestWiden, { who, text: clip(req.text, 80) }));
      else if (out.kind === "none") d.digest(fill(W.digestNone, { who, text: clip(req.text, 80) }));
      return out;
    },
    sweep() {
      if (!iam) return [];
      W = standingWords(d.ownerLang);
      const now = d.now();
      const gone: Grant[] = [];
      for (const g of iam.all()) {
        if (!g.revoked && g.until <= now) {
          iam.revoke(g.id, now, "expired");
          gone.push(g);
          d.log({ kind: "standing_revoke", at: now, grant: g.id, person: g.person, env: g.env, late: now - g.until });
          d.digest(fill(W.digestRevoke, { person: g.person, env: g.env }));
        }
      }
      return gone;
    },
    tap(askId, yes) {
      W = standingWords(d.ownerLang);
      const a = asks.get(askId);
      if (!a) return [];
      asks.delete(askId);
      d.log({ kind: "standing_tap", at: d.now(), ask: askId, yes });
      if (!yes) return [];
      const auth: Authority = { owner: d.owner, auto: d.auto.name, via: "tap", ask: askId };
      const out: Done[] = [];
      const person = a.req.person;
      for (const w of a.waiting) {
        if (!w.act || !person) continue;
        if (w.act.kind === "release.run") {
          const ran = runRelease(w.act, undefined, auth, d.now(), w.act.through);
          out.push({ act: w.act, authority: auth, did: fill(W.didReleaseTap, { version: w.act.version, steps: ran.join(W.list) }) });
          continue;
        }
        if (w.act.kind === "expense.approve" && expenses?.claim(w.act.claim)?.state !== "open") continue;
        const r = doAct(w.act, auth, person, d.now());
        out.push({ act: w.act, authority: auth, did: r.did, ...(r.head ? { head: r.head } : {}), ...(r.amount ? { amount: r.amount } : {}) });
      }
      for (const x of out) d.digest(digestLine(x.did, x.authority, a.req));
      return out;
    },
  };
}

function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  return [...t].length > n ? [...t].slice(0, n - 1).join("") + "…" : t;
}
