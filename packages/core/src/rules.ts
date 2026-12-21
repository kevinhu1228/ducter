// 你的规则 / Your rules (D89): who does which kind of work, said in the conversation and kept
// here (rules.json in the data folder). The partner saves one with its rule_save tool after it
// restated the rule and the person agreed; the Partner page lists them and removes them (不要这条
// / Remove). There is no rule editor: a rule is added only by saying it, except (D538) a placement
// rule, which a computer's 关于这台 / About this computer can also add and change (多放 / 少放 this
// computer, for heavy work, web work or all work).
import { NEW_TASK_EFFORTS } from "./settings.ts";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { isHarnessId, isWorkKind, type Place, type PlaceRule, type RuleView, type TaskNeeds, type WorkKind } from "@ducter/protocol";
import { agentIdOk } from "@ducter/protocol/src/harnesses.ts";

export const RULES_FILE = "rules.json";
export const MAX_RULES = 50;
/** #781: a full list refuses the new rule with this, never drops the person's oldest one in silence. */
export const RULES_FULL = `${MAX_RULES} rules are kept already: the person removes an old one on the Partner page (Your rules) first.`;
/** A set of words or kinds, as a key that ignores their order. */
const setKey = (xs: readonly string[] | undefined) => [...(xs ?? [])].sort().join();

export interface RulesStore {
  list(): RuleView[];
  /** D372: kinds: the kinds of work it covers; never: never this agent (model) for that work. */
  add(r: { text: string; harness: import("@ducter/protocol").TaskAgentId; model?: string; match: string[]; device?: string; kinds?: string[]; never?: boolean; effort?: string }): RuleView & { replaced?: { id: string; text: string; match: string[]; kinds?: string[] }[] };
  /** D165: a rule about what it tells the person (这类不用告诉我, or a kind that may wake them). */
  addNotice(r: { text: string; kind: string; sender?: string; wake?: boolean; kinds?: WorkKind[]; match?: string[] }): RuleView;
  /**
   * D538: a placement rule: prefer (or avoid) a computer for heavy work, web work, or any work (kinds
   * or match narrow it). The same computer and the same work said again replaces the older one (多放
   * turns into 少放); `id` changes that one in place (its 关于这台 / About this computer card).
   */
  addWhere(r: { text: string; device: string; avoid?: boolean; heavy?: boolean; web?: boolean; kinds?: string[]; match?: string[]; id?: string }): RuleView;
  /** D538: the Nowledge Mem memory a placement rule is mirrored to (undefined: no longer). */
  setMem(id: string, mem: string | undefined): void;
  remove(id: string): boolean;
  /** D1073: Undo of a removal: the rules back as they were (same ids, same place by age). */
  restore(rs: RuleView[]): number;
  onChange(fn: () => void): () => void;
}

export function openRules(dataDir: string, now: () => Date = () => new Date(), allowAgent?: (id: string) => boolean): RulesStore {
  const path = join(dataDir, RULES_FILE);
  let rules: RuleView[] = [];
  if (existsSync(path)) {
    try {
      const raw = JSON.parse(readFileSync(path, "utf8"));
      if (Array.isArray(raw?.rules)) rules = raw.rules.filter((r: RuleView) => r && typeof r.id === "string" && typeof r.text === "string" && (agentIdOk(r.harness) || (r.notice && typeof r.notice.kind === "string") || (r.where && typeof r.device === "string" && !!r.device)));
    } catch (err) {
      console.warn(`[rules] ${path} is unreadable; starting with none:`, (err as Error).message);
    }
  }
  const listeners = new Set<() => void>();
  const save = () => {
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify({ rules }, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, path);
    listeners.forEach((fn) => fn());
  };
  return {
    list: () => rules.map((r) => ({ ...r, match: [...r.match], ...(r.kinds ? { kinds: [...r.kinds] } : {}), ...(r.where ? { where: { ...r.where } } : {}) })),
    add(r) {
      // D763 phase 2: a built-in harness, or an installed & consented ACP agent allowed by core.
      if (!(isHarnessId(r.harness) || (agentIdOk(r.harness) && !!allowAgent?.(r.harness)))) throw new Error(`unknown AI agent ${r.harness}`);
      const text = r.text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
      if (!text) throw new Error("a rule needs its words");
      const match = [...new Set(r.match.map((m) => String(m).trim().toLowerCase()).filter((m) => m.length > 0 && m.length <= 40))].slice(0, 16);
      const kinds = [...new Set((r.kinds ?? []).filter(isWorkKind))];
      if (!match.length && !kinds.length) throw new Error("a rule needs a kind of work or at least one word that marks it");
      const never = r.never === true;
      const overlaps = (x: RuleView) => x.match.some((m) => match.includes(m)) || (x.kinds ?? []).some((k) => kinds.includes(k));
      // The same kind of work said again: the newer rule replaces the older one (newest wins). D372:
      // a "never" rule replaces an older one for the same agent, and a rule that sends this work to
      // the agent it now rules out; a rule that sends it somewhere replaces the older one and any
      // "never" for the agent it now names. #781: never in silence: the replaced rules ride on the new
      // one's answer (`replaced`), so the partner says which went and what else they covered; words
      // are often one kind of work in two languages ("backend", "后端"), so code never splits them.
      const replaced = (x: RuleView) => {
        if (x.notice || x.where || !overlaps(x)) return false;
        if (never) return x.harness === r.harness && (!!x.never || !x.model || !r.model || x.model === r.model);
        return x.never ? x.harness === r.harness : true;
      };
      const gone = rules.filter(replaced);
      const kept = rules.filter((x) => !replaced(x));
      if (kept.length >= MAX_RULES) throw new Error(RULES_FULL);
      const device = r.device?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64);
      const rule: RuleView = { id: `rule_${randomBytes(5).toString("hex")}`, text, harness: r.harness, ...(r.model ? { model: r.model } : {}), match, ...(kinds.length ? { kinds } : {}), ...(never ? { never: true as const } : {}), createdAt: now().toISOString(), ...(device && !never ? { device } : {}), ...(r.effort && !never && NEW_TASK_EFFORTS.includes(r.effort) ? { effort: r.effort } : {}) };
      rules = [...kept, rule];
      save();
      return { ...rule, ...(gone.length ? { replaced: gone.map((x) => ({ id: x.id, text: x.text, match: [...x.match], ...(x.kinds ? { kinds: [...x.kinds] } : {}) })) } : {}) };
    },
    addNotice(r) {
      const text = r.text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
      if (!text) throw new Error("a rule needs its words");
      const sender = r.sender?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80) || undefined;
      const notice = { kind: r.kind, ...(sender ? { sender } : {}), ...(r.wake ? { wake: true } : {}) };
      // D437: a 这类不用复查 rule covers kinds of work or words (none: everything).
      const kinds = [...new Set((r.kinds ?? []).filter(isWorkKind))];
      const match = [...new Set((r.match ?? []).map((m) => String(m).trim().toLowerCase()).filter((m) => m.length > 0 && m.length <= 40))].slice(0, 16);
      const sameScope = (x: RuleView) => setKey(x.kinds) === setKey(kinds) && setKey(x.match) === setKey(match);
      // The same kind (and sender, and scope) said again replaces the older rule.
      rules = rules.filter((x) => !(x.notice && x.notice.kind === notice.kind && (x.notice.sender ?? "") === (notice.sender ?? "") && Boolean(x.notice.wake) === Boolean(notice.wake) && sameScope(x)));
      const rule: RuleView = { id: `rule_${randomBytes(5).toString("hex")}`, text, harness: "", match, ...(kinds.length ? { kinds } : {}), createdAt: now().toISOString(), notice };
      if (rules.length >= MAX_RULES) throw new Error(RULES_FULL);
      rules = [...rules, rule];
      save();
      return { ...rule, match: [...match], ...(kinds.length ? { kinds: [...kinds] } : {}), notice: { ...notice } };
    },
    addWhere(r) {
      const text = r.text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
      if (!text) throw new Error("a rule needs its words");
      const device = r.device.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64);
      if (!device) throw new Error("a placement rule names its computer");
      const at = r.id ? rules.findIndex((x) => x.id === r.id && x.where) : -1;
      const old = at >= 0 ? rules[at]! : undefined;
      // #781: a change by id (About this computer's 多放 / 少放) keeps the work the rule was narrowed
      // to (its kinds and words) unless the change says them anew.
      const kinds = [...new Set((r.kinds ?? old?.kinds ?? []).filter(isWorkKind))];
      const match = [...new Set((r.match ?? old?.match ?? []).map((m) => String(m).trim().toLowerCase()).filter((m) => m.length > 0 && m.length <= 40))].slice(0, 16);
      const where: PlaceRule = { ...(r.avoid ? { avoid: true as const } : {}), ...(r.heavy ? { heavy: true as const } : {}), ...(r.web ? { web: true as const } : {}) };
      // #781: the same work in another order is the same work.
      const scope = (x: RuleView) => `${x.device?.toLowerCase()}|${x.where?.heavy ? 1 : 0}${x.where?.web ? 1 : 0}|${setKey(x.kinds)}|${setKey(x.match)}`;
      const rule: RuleView = {
        id: old?.id ?? `rule_${randomBytes(5).toString("hex")}`,
        text,
        harness: "",
        match,
        ...(kinds.length ? { kinds } : {}),
        createdAt: old?.createdAt ?? now().toISOString(),
        device,
        where: { ...where, ...(old?.where?.mem ? { mem: old.where.mem } : {}) },
      };
      // The same computer and the same work said again: the newer word replaces the older one.
      const mine = scope(rule);
      rules = rules.filter((x) => x.id === rule.id || !(x.where && scope(x) === mine));
      if (!old && rules.length >= MAX_RULES) throw new Error(RULES_FULL);
      rules = old ? rules.map((x) => (x.id === rule.id ? rule : x)) : [...rules, rule];
      save();
      return { ...rule, match: [...match], where: { ...rule.where } };
    },
    setMem(id, mem) {
      const r = rules.find((x) => x.id === id && x.where);
      if (!r || r.where!.mem === mem) return;
      const { mem: _m, ...rest } = r.where!;
      rules = rules.map((x) => (x === r ? { ...x, where: { ...rest, ...(mem ? { mem } : {}) } } : x));
      save();
    },
    remove(id) {
      const before = rules.length;
      rules = rules.filter((r) => r.id !== id);
      if (rules.length === before) return false;
      save();
      return true;
    },
    restore(rs) {
      const have = new Set(rules.map((r) => r.id));
      // A placement rule's Mem copy was let go with it: it is mirrored afresh (no stale mem id).
      const back = rs.filter((r) => r && typeof r.id === "string" && !have.has(r.id)).map((r) => (r.where?.mem ? { ...r, where: (({ mem: _m, ...w }) => w)(r.where) } : r));
      if (!back.length) return 0;
      rules = [...rules, ...back].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      save();
      return back.length;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** The work a rule is matched against: its words, and (D372) its kind of work. */
export interface RuleWork {
  title: string;
  brief?: string;
  kind?: WorkKind;
}

/** Whether a rule covers this work: by its words ("word"), or by its kind of work ("kind"). */
function covers(r: RuleView, w: RuleWork, hay: string): "word" | "kind" | undefined {
  if (r.match.some((m) => hasWord(hay, m))) return "word";
  if (w.kind && r.kinds?.includes(w.kind)) return "kind";
  return undefined;
}

/**
 * The rule that sends this work to an agent, if any: the newest whose words appear in the title
 * or brief; else (D372) the newest that names its kind of work. Words are the more specific.
 */
export function ruleFor(rules: RuleView[], work: RuleWork): RuleView | undefined {
  const hay = `${work.title}\n${work.brief ?? ""}`.toLowerCase();
  let byKind: RuleView | undefined;
  for (let i = rules.length - 1; i >= 0; i--) {
    const r = rules[i]!;
    if (r.notice || r.never || r.where) continue;
    const c = covers(r, work, hay);
    if (c === "word") return r;
    if (c === "kind") byKind ??= r;
  }
  return byKind;
}

/** D372: the rules that say never an agent (or one of its models) for this work. */
export function neverFor(rules: RuleView[], work: RuleWork): RuleView[] {
  const hay = `${work.title}\n${work.brief ?? ""}`.toLowerCase();
  return rules.filter((r) => r.never && !r.notice && !r.where && covers(r, work, hay));
}

/**
 * D538: a placement rule kept from a computer's card, in the person's language, since nobody said it
 * in a sentence: 「构建、测试这类重活多放 haswell」, "Less web work on hel".
 */
export function placeRuleText(lang: string | undefined, device: string, avoid: boolean, work: "heavy" | "web" | "all"): string {
  if ((lang ?? "").toLowerCase().startsWith("zh")) {
    const what = work === "heavy" ? "构建、测试这类重活" : work === "web" ? "上网的活" : "活";
    return `${what}${avoid ? "少放" : "多放"} ${device}`;
  }
  const what = work === "heavy" ? "heavy work (builds, tests)" : work === "web" ? "web work" : "work";
  return `${avoid ? "Less" : "More"} ${what} on ${device}`;
}

/** D538: web work, as a placement rule's "web" means it: a page to read, a sign-in, a purchase, a browser place. */
export const browsesFor = (needs: TaskNeeds | undefined, place?: Place) => !!(needs?.browse || needs?.signedIn || needs?.buy || place?.kind === "browser");

/**
 * D538: the person's placement rules that speak for this work, newest first: heavy ones for heavy
 * work, web ones for web work, the rest for any work (narrowed by their kinds or words, when given).
 * Which work is heavy is the partner's judgment (needs.heavy); this only reads what it recorded.
 */
export function placeRulesFor(rules: RuleView[], work: RuleWork, needs: TaskNeeds | undefined, place?: Place): RuleView[] {
  const hay = `${work.title}\n${work.brief ?? ""}`.toLowerCase();
  const web = browsesFor(needs, place);
  // #781: the most specific first (its words in the task, then its kind, then heavy or web work, then
  // any work), newest first within each, so an older, broader rule never ties a newer, narrower one.
  const rank = (r: RuleView) => {
    const c = r.match.length || r.kinds?.length ? covers(r, work, hay) : undefined;
    return c === "word" ? 0 : c === "kind" ? 1 : r.where!.heavy || r.where!.web ? 2 : 3;
  };
  return rules
    .filter((r) => {
      if (!r.where || !r.device) return false;
      const shaped = !!(r.where.heavy || r.where.web);
      if (shaped && !((r.where.heavy && needs?.heavy) || (r.where.web && web))) return false;
      if (r.match.length || r.kinds?.length) return !!covers(r, work, hay);
      return true;
    })
    .reverse()
    .map((r, i) => ({ r, i, k: rank(r) }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.r);
}

/** D372: whether a never rule rules out this agent and model. */
/**
 * D1086 (#782): the rules worth tidying, by code facts only: a rule that names a computer no longer
 * among the person's (by name, id or an old name), and a rule that says exactly what a newer one says
 * (the newer is kept). With no computers known yet, nothing is called gone.
 */
export function tidyRules(rules: RuleView[], computers: readonly { id: string; name: string; home?: boolean; aliases?: readonly string[] }[] | undefined): RuleView[] {
  const known = (d: string) => {
    const w = d.trim().toLowerCase();
    return !!computers?.some((c) => c.id.toLowerCase() === w || c.name.toLowerCase() === w || (c.home && w === "local") || (c.aliases ?? []).some((a) => a.toLowerCase() === w));
  };
  const key = (r: RuleView) => JSON.stringify([r.harness, r.model ?? "", !!r.never, r.device?.toLowerCase() ?? "", [...r.match].sort(), [...(r.kinds ?? [])].sort(), r.where ?? null, r.notice ?? null, (r as { effort?: string }).effort ?? ""]);
  const newest = new Map<string, string>();
  for (const r of rules) newest.set(key(r), r.id);
  return rules.map((r) => {
    const { tidy: _t, ...plain } = r;
    if (r.device && computers?.length && !known(r.device)) return { ...plain, tidy: "gone" as const };
    if (newest.get(key(r)) !== r.id) return { ...plain, tidy: "same" as const };
    return plain;
  });
}

export const rulesOut = (r: RuleView, t: { harness: string; model?: string }) => r.harness === t.harness && (!r.model || r.model === t.model);

/** A Latin word matches whole words only ("ui" is not in "build"); other scripts match as written. */
function hasWord(hay: string, word: string): boolean {
  if (!/^[\x00-\x7f]+$/.test(word)) return hay.includes(word);
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(hay);
}
