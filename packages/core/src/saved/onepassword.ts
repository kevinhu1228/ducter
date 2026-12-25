// D1156 (issue #895, design/autofill.md §6b): sign-ins that stay in 1Password. A saved sign-in may
// be a pointer (its site, user name, and its vault's and item's ids); the password is read at the
// moment of the fill, by 1Password's own `op` command with a service account's token, typed, and let go of.
//
// What this file holds to, whatever happens:
//   - the token goes only into the environment of that one `op` process (op.ts): never its arguments,
//     a log, the Log, a client or a model;
//   - `op`'s own output never leaves here: an error is one of a few codes (OnePasswordWhy), never its text;
//   - one item is read at a time, for one part of it, and only if it still names the site asked for;
//     `op`'s own cache is off, so nothing is kept between reads;
//   - every call has a limit, at most two run at once, a miss is remembered for a minute, and nothing
//     is asked while 1Password's own limit stands (a family account has 1,000 requests a day);
//   - Ducter never installs `op`: it says the one line that does.
//
// The commands, their JSON and their errors: research/324-1password-cli.md. An item is read as JSON
// because its fields say what they are for (`purpose`), so a second field called "password" can't be
// taken for the password. Not yet run against the real service.
import { createHmac, randomBytes } from "node:crypto";
import type { OnePasswordCheck, OnePasswordProblem, OnePasswordView, OnePasswordWhy } from "@ducter/protocol/src/saved.ts";
import { onSite, sharedSuffix, siteOf } from "@ducter/protocol/src/saved.ts";
import { installLine, realOp, said, type Op, type OpResult, type Said } from "./op.ts";
import type { SavedStore } from "./store.ts";

export const OP_PAGE = "https://www.1password.dev/cli/get-started";
/** One value: a person is waiting on the page. A list of a big vault takes longer; a connect or a look as a whole has its own limit. */
export const OP_READ_MS = 20_000;
export const OP_LIST_MS = 30_000;
export const OP_ALL_MS = 90_000;
/** How long a tool's answer waits for a fresh list before it goes with the one it has. */
const LOOK_WAIT_MS = 8_000;
/** The list is read again when it is older than this and somebody looks (1Password counts requests by the day). */
export const RETRY_MS = 30_000;
const LOOK_EVERY_MS = 10 * 60_000;
/** How long one item's miss is answered without asking again. */
const MISS_MS = 60_000;
const AT_ONCE = 2;
/** The first `op` that takes a service account (its docs). */
const OP_MIN = [2, 18];

/** What a list of a vault says about one sign-in. */
export interface FoundSignIn {
  vault: string;
  item: string;
  title: string;
  username: string;
  sites: string[];
}

/** A name from a vault others may write in, as Ducter shows it: one line, nothing invisible, not too long. */
export function plainName(raw: unknown, max = 80): string {
  const s = String(typeof raw === "string" ? raw : "").replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
  const chars = Array.from(s);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : s;
}

/** An item's websites a fill may trust: a real host one owner has (or this machine's own), from an http(s) address. */
export function itemSites(urls: unknown): string[] {
  const list = Array.isArray(urls) ? (urls as { href?: unknown; primary?: unknown }[]) : [];
  const out: string[] = [];
  for (const u of [...list].sort((a, b) => Number(!!b?.primary) - Number(!!a?.primary))) {
    const href = String(u?.href ?? "").trim();
    // Another scheme (mailto:, androidapp://), or a name before the host (me@bank.example): not a website's address.
    if (!href || (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(href) && !/^https?:\/\//i.test(href)) || /^(?:https?:\/\/)?[^/?#]*@/i.test(href)) continue;
    const s = siteOf(href);
    if (!s || sharedSuffix(s)) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

export class OnePasswordError extends Error {
  constructor(public why: OnePasswordWhy) {
    super(WHY_TEXT[why]);
  }
}

/** Another connect, or a Remove, came while this one was asking: nothing of it is kept. */
export class Superseded extends Error {}

/** For a task: what happened, in Ducter's words (never `op`'s). */
export const WHY_TEXT: Record<OnePasswordWhy, string> = {
  not_installed: "1Password's op command isn't installed on the home",
  unsafe_op: "the op command on the home can be changed by another account there, so Ducter doesn't run it",
  old: "the op command on the home is too old for this",
  moved_op: "the op command on the home is no longer where it was, and the user hasn't said to use another one",
  token: "1Password no longer accepts the token Ducter has",
  unreachable: "1Password couldn't be reached",
  slow: "1Password took too long to answer",
  limit: "1Password's limit on requests was reached",
  failed: "1Password didn't answer as expected",
  moved: "that sign-in is no longer in the vault Ducter can see in 1Password",
  none: "there is no sign-in for this site in the vault Ducter can see in 1Password",
  no_password: "that sign-in has no password in 1Password",
  no_code: "that sign-in has no one-time code in 1Password",
};

/**
 * What was read, remembered only as fingerprints: enough to hide the value in a page that echoes it,
 * not to know it. A rolling hash finds a candidate, an HMAC under this process's own key confirms it.
 */
export class Fingerprints {
  private key = randomBytes(32);
  private base = (randomBytes(4).readUInt32LE(0) | 1) >>> 0;
  private byLength = new Map<number, Map<number, Set<string>>>();
  private mac = (s: string) => createHmac("sha256", this.key).update(s).digest("base64");
  private roll(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, this.base) + s.charCodeAt(i)) | 0;
    return h;
  }
  add(value: string): void {
    if (value.length < 6) return; // as every saved value: shorter would hide ordinary words
    const m = this.byLength.get(value.length) ?? new Map<number, Set<string>>();
    this.byLength.set(value.length, m);
    const h = this.roll(value);
    m.set(h, (m.get(h) ?? new Set()).add(this.mac(value)));
  }
  scrub(text: string): string {
    let out = text;
    for (const n of [...this.byLength.keys()].sort((a, b) => b - a)) {
      if (out.length < n) continue;
      const m = this.byLength.get(n)!;
      let top = 1;
      for (let i = 1; i < n; i++) top = Math.imul(top, this.base);
      let h = this.roll(out.slice(0, n));
      let from = 0;
      let built = "";
      for (let i = 0; ; ) {
        const set = m.get(h);
        // A code is a whole number, never six digits inside a longer one.
        const s = set ? out.slice(i, i + n) : "";
        const whole = !/^\d+$/.test(s) || (!/\d/.test(out[i - 1] ?? "") && !/\d/.test(out[i + n] ?? ""));
        if (set && whole && set.has(this.mac(s))) {
          built += `${out.slice(from, i)}••••••`;
          i = from = i + n;
          if (i + n > out.length) break;
          h = this.roll(out.slice(i, i + n));
          continue;
        }
        if (i + n >= out.length) break;
        h = (Math.imul((h - Math.imul(out.charCodeAt(i), top)) | 0, this.base) + out.charCodeAt(i + n)) | 0;
        i++;
      }
      out = built + out.slice(from);
    }
    return out;
  }
}

type Part = "username" | "password" | "code";

export interface OnePassword {
  view(): OnePasswordView;
  /** Keep a token, once 1Password has answered to it. Throws OnePasswordError, or Superseded. */
  connect(token: string): Promise<void>;
  /** Read the list again (one at a time; a second caller waits on the same one). Never throws: the view says what went wrong. */
  look(): Promise<void>;
  /** Read it again if it is old, waiting a little at most. */
  fresh(): Promise<void>;
  /** Run the `op` at this path from now on: the one the view offered (foundOp). */
  use(path: string): Promise<void>;
  /** One value of one sign-in, now, for a page on this site. Throws OnePasswordError. */
  read(handle: string, part: Part, site: string): Promise<string>;
  /** The person asked to try again: a miss just now isn't answered from memory. */
  retry(): void;
  /** Why a sign-in on this site is the person's to do, when 1Password is connected; undefined when that says nothing. */
  whyNot(site: string): Promise<OnePasswordWhy | undefined>;
  remove(): void;
  scrub(text: string): string;
}

interface Field {
  id?: unknown;
  type?: unknown;
  purpose?: unknown;
  value?: unknown;
  totp?: unknown;
}

export interface OnePasswordOptions {
  store: SavedStore;
  op?: Op;
  /** Folders tasks work in: an `op` there is never run. */
  avoid?: () => string[];
  now?: () => number;
  platform?: string;
  /** For the report: this Ducter's version. */
  version?: string;
  readMs?: number;
  listMs?: number;
  allMs?: number;
  lookWaitMs?: number;
}

export function createOnePassword(o: OnePasswordOptions): OnePassword {
  const { store } = o;
  const op = o.op ?? realOp(o.avoid ? { avoid: o.avoid } : {});
  const now = o.now ?? (() => Date.now());
  const readMs = o.readMs ?? OP_READ_MS;
  const listMs = o.listMs ?? OP_LIST_MS;
  const allMs = o.allMs ?? OP_ALL_MS;
  const seen = new Fingerprints();
  const iso = () => new Date(now()).toISOString();

  let looking: Promise<void> | undefined;
  // The next `fresh` reads it whatever its age: a fill just missed, and the person may be mending it.
  let isStale = false;
  let triedAt = -Infinity;
  // 1Password's own limit: when it said it would answer again (its words), else after ten minutes.
  let limitUntil = -Infinity;
  const misses = new Map<string, { why: OnePasswordWhy; until: number }>();
  let connecting: AbortController | undefined;
  let lastCheck: OnePasswordCheck | undefined;
  let lastFill: { part: Part; why?: OnePasswordWhy; rule?: string; code?: number | null; ms: number } | undefined;

  // ---------- Running `op` ----------

  let running = 0;
  const waiting: (() => void)[] = [];
  const run = async (path: string, args: string[], c: { token?: string; timeoutMs: number; signal?: AbortSignal }): Promise<OpResult> => {
    // `op` takes an empty token as none, and reads as whoever is signed in on this computer.
    if (args[0] !== "--version" && !c.token) return { code: null, out: "", err: "" };
    if (running >= AT_ONCE) await new Promise<void>((r) => waiting.push(r));
    running++;
    try {
      return await op.run(path, args, c);
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
  /** The `op` to run: the one kept at connect while it stands; never another one by itself. */
  const command = (): { path?: string; problem?: OnePasswordProblem; found?: string; open?: string } => {
    const kept = store.onePassword()?.op;
    if (kept && op.safe(kept)) return { path: kept };
    const found = op.find();
    if (!found) {
      const open = op.unsafe?.();
      return open ? { problem: "unsafe_op", open } : { problem: "not_installed" };
    }
    return store.onePassword() ? { problem: "moved_op", found } : { path: found };
  };
  const noteLimit = (r: OpResult) => {
    const m = /retry in (?:(\d+) hours?)?(?: and )?(?:(\d+) minutes?)?/i.exec(r.err);
    const ms = (Number(m?.[1] ?? 0) * 60 + Number(m?.[2] ?? 0)) * 60_000;
    limitUntil = now() + (ms ? Math.min(ms, 24 * 3_600_000) : LOOK_EVERY_MS);
  };

  // ---------- One look, step by step ----------

  const id = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9]{1,64}$/.test(v) ? v : "");
  interface Counts {
    vaults: number;
    signins: number;
    noSite: number;
    withUser: number;
    withUrls: number;
  }
  interface Got {
    vaults: string[];
    found: FoundSignIn[];
    noSite: number;
  }

  /** What is safe to paste in a public issue: steps, counts and which known text it was. Never a name, a site, a path, the token or `op`'s own words. */
  const reportOf = (c: { ok: boolean; stopped?: OnePasswordCheck["stopped"]; version?: string; why?: OnePasswordWhy; said?: Said; result?: OpResult; counts: Counts; path?: string; ms: number }): string => {
    const place = !c.path ? "not found" : /homebrew|linuxbrew|Caskroom/i.test(c.path) ? "Homebrew" : /WinGet/i.test(c.path) ? "winget" : /^(?:\/usr\/|C:\\Program Files)/i.test(c.path) ? "a system folder" : "another folder";
    const order = ["op", "version", "vaults", "signins"] as const;
    const at = c.stopped ? order.indexOf(c.stopped) : order.length;
    const step = (i: number, okText: string) => (i < at ? okText : i === at ? "stopped here" : "not reached");
    return [
      "Ducter's 1Password check",
      `when: ${iso()}`,
      `ducter: ${o.version ?? "unknown"}`,
      `system: ${o.platform ?? process.platform} ${process.arch}`,
      `op command: ${step(0, `found in ${place}`)}`,
      `op version: ${step(1, c.version ?? "unknown")}`,
      `vaults: ${step(2, String(c.counts.vaults))}`,
      `sign-ins: ${step(3, `${c.counts.signins} with a website, ${c.counts.noSite} without; ${c.counts.withUser} with a user name, ${c.counts.withUrls} with addresses in the list`)}`,
      `result: ${c.ok ? "ok" : (c.why ?? "failed")}`,
      ...(c.ok ? [] : [`matched: ${c.said?.rule ?? "none"}`, `exit code: ${c.result ? (c.result.code ?? "none") : "not run"}`]),
      `took: ${(c.ms / 1000).toFixed(1)} s`,
      ...(lastFill ? [`last fill: ${lastFill.part}, ${lastFill.why ?? "ok"}${lastFill.why ? `, matched ${lastFill.rule ?? "none"}, exit code ${lastFill.code ?? "none"}` : ""}, ${(lastFill.ms / 1000).toFixed(1)} s`] : []),
    ].join("\n");
  };

  /** Everything a connect or a look asks, in order, within one limit; what it got as far as is kept for the report. */
  const ask = async (token: string, path: string | undefined, problem: OnePasswordProblem | undefined, outer?: AbortSignal): Promise<Got> => {
    const from = now();
    const counts: Counts = { vaults: 0, signins: 0, noSite: 0, withUser: 0, withUrls: 0 };
    let stopped: OnePasswordCheck["stopped"] = "op";
    let version: string | undefined;
    let result: OpResult | undefined;
    let was: Said | undefined;
    const all = new AbortController();
    let late = false;
    const timer = setTimeout(() => ((late = true), all.abort()), allMs);
    const drop = () => all.abort();
    outer?.addEventListener("abort", drop, { once: true });
    if (outer?.aborted) drop();
    const keep = (ok: boolean, why?: OnePasswordWhy) => {
      const facts = { ok, ...(ok ? {} : { stopped }), ...(version ? { version } : {}) };
      lastCheck = { ...facts, report: reportOf({ ...facts, ...(why ? { why } : {}), ...(was ? { said: was } : {}), ...(result ? { result } : {}), counts, ...(path ? { path } : {}), ms: now() - from }) };
    };
    const no = (why: OnePasswordProblem): never => {
      throw new OnePasswordError(why);
    };
    const call = async (args: string[], c: { token?: string; timeoutMs: number }): Promise<string> => {
      result = await run(path!, args, { ...c, signal: all.signal });
      was = said(result);
      if (was?.problem === "limit") noteLimit(result);
      // A vault that isn't there any more is told by the vault list, not here.
      if (was) no(was.problem ?? "failed");
      return result.out;
    };
    const list = async (args: string[]): Promise<Record<string, unknown>[]> => {
      const out = await call([...args, "--format", "json"], { token, timeoutMs: listMs });
      let v: unknown;
      try {
        v = out.trim() ? JSON.parse(out) : [];
      } catch {
        v = undefined; // not JSON: said as a failure, never with its text
      }
      if (v === null) return [];
      if (!Array.isArray(v)) was = { rule: "not_json" };
      return Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : no("failed");
    };
    try {
      if (problem || !path) no(problem ?? "not_installed");
      stopped = "version";
      const [major, minor, patch] = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(await call(["--version"], { timeoutMs: readMs }))?.slice(1) ?? [];
      version = major ? [major, minor, patch].filter(Boolean).join(".") : undefined;
      if (Number(major ?? 0) < OP_MIN[0]! || (Number(major) === OP_MIN[0] && Number(minor) < OP_MIN[1]!)) (was = { rule: "too_old" }), no("old");
      stopped = "vaults";
      const vaults = (await list(["vault", "list"])).filter((v) => id(v.id));
      counts.vaults = vaults.length;
      stopped = "signins";
      const found: FoundSignIn[] = [];
      for (const v of vaults)
        for (const it of await list(["item", "list", "--vault", id(v.id), "--categories", "Login"])) {
          if (!id(it.id) || it.state === "ARCHIVED") continue;
          if (Array.isArray(it.urls) && it.urls.length) counts.withUrls++;
          const sites = itemSites(it.urls);
          if (!sites.length) {
            counts.noSite++;
            continue;
          }
          // The list gives the user name there. One that can't be shown as it is, is read from the item when it is filled.
          const raw = typeof it.additional_information === "string" ? it.additional_information : "";
          const shown = plainName(raw, 200);
          const username = shown === raw && !/^[—–-]?$/.test(raw) ? raw : "";
          if (username) counts.withUser++;
          counts.signins++;
          found.push({ vault: id(v.id), item: id(it.id), title: plainName(it.title), username, sites });
        }
      keep(true);
      return { vaults: vaults.map((v) => plainName(v.name, 40) || id(v.id)), found, noSite: counts.noSite };
    } catch (e) {
      if (outer?.aborted) throw new Superseded();
      const err = late ? new OnePasswordError("slow") : e instanceof OnePasswordError ? e : new OnePasswordError("failed");
      keep(false, err.why);
      throw err;
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener("abort", drop);
    }
  };

  const api: OnePassword = {
    view() {
      const s = store.onePassword();
      const install = installLine(o.platform ? { platform: o.platform } : {});
      const at = command();
      const signins = store.view().items.filter((x) => x.in === "onepassword").length;
      const problem = s ? (at.problem ?? s.problem) : undefined;
      return {
        on: !!s,
        op: !!(at.path ?? at.found),
        ...(at.path ? { opPath: at.path } : {}),
        ...(at.found ? { foundOp: at.found } : {}),
        ...(at.open ? { unsafeOp: at.open } : {}),
        ...(install ? { install } : {}),
        page: OP_PAGE,
        ...(s ? { vaults: s.vaults, count: signins, noSite: s.noSite, lookedAt: s.lookedAt } : {}),
        ...(problem ? { problem } : {}),
        ...(lastCheck ? { check: lastCheck } : {}),
      };
    },
    async connect(token) {
      connecting?.abort();
      const mine = (connecting = new AbortController());
      try {
        // The first time, the page shows the path and the one found now is kept; a new token never brings another `op` with it.
        const { path, problem } = command();
        const got = await ask(token, path, problem, mine.signal);
        if (connecting !== mine) throw new Superseded();
        store.keepOnePassword({ token, op: path!, ...got, lookedAt: iso() });
        isStale = false;
        limitUntil = -Infinity;
        misses.clear();
      } finally {
        if (connecting === mine) connecting = undefined;
      }
    },
    look() {
      return (looking ??= (async () => {
        const token = store.onePassword()?.token;
        if (!token) return;
        triedAt = now();
        const at = command();
        const still = () => store.onePassword()?.token === token;
        try {
          const got = await ask(token, at.path, at.problem);
          // Removed, or another token pasted, while 1Password was answering: that answer is for nobody.
          if (!still()) return;
          store.keepOnePassword({ token, ...(at.path ? { op: at.path } : {}), ...got, lookedAt: iso() });
          limitUntil = -Infinity;
          misses.clear();
        } catch (e) {
          const why = e instanceof OnePasswordError ? (e.why as OnePasswordProblem) : "failed";
          // Where `op` is, is seen afresh every time (view): not a problem to keep.
          if (still() && !at.problem) store.onePasswordProblem(why);
        }
        isStale = false;
      })().finally(() => (looking = undefined)));
    },
    async fresh() {
      const s = store.onePassword();
      if (!s || command().problem) return;
      const age = now() - Date.parse(s.lookedAt);
      const since = now() - triedAt;
      // At its limit, asking again only keeps it there.
      if (s.problem === "limit" && now() < limitUntil) return;
      if (!isStale) {
        // Another problem may have passed by itself (the network came back): asked again, at most twice a minute.
        if (s.problem ? since < RETRY_MS : age >= 0 && age < LOOK_EVERY_MS) return;
      } else if (since < MISS_MS) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([api.look(), new Promise((r) => (timer = setTimeout(r, o.lookWaitMs ?? LOOK_WAIT_MS)))]);
      clearTimeout(timer);
    },
    async use(path) {
      const s = store.onePassword();
      if (!s || op.find() !== path) throw new OnePasswordError("not_installed");
      store.onePasswordOp(path);
      await api.look();
    },
    async read(handle, part, site) {
      const s = store.onePassword();
      const at = store.pointer(handle);
      if (!s || !at) throw new OnePasswordError("moved");
      const from = now();
      const key = `${at.vault}/${at.item}/${part}`;
      const cmd = command();
      if (cmd.problem) throw new OnePasswordError(cmd.problem);
      if (s.problem === "limit" && now() < limitUntil) throw new OnePasswordError("limit");
      const miss = misses.get(key);
      if (miss && now() < miss.until) throw new OnePasswordError(miss.why);
      const call = (args: string[]) => run(cmd.path!, args, { token: s.token, timeoutMs: readMs });
      const args = ["item", "get", at.item, "--vault", at.vault];
      let r = await call([...args, "--format", "json"]);
      let was = said(r);
      let why: OnePasswordWhy | undefined = was && (was.gone ? "moved" : was.problem);
      let value = "";
      if (!was) {
        let it: { id?: unknown; state?: unknown; urls?: unknown; fields?: unknown } = {};
        try {
          it = (JSON.parse(r.out) ?? {}) as typeof it;
        } catch {
          was = { rule: "not_json" };
        }
        const fields = (Array.isArray(it.fields) ? it.fields : []) as Field[];
        const text = (v: unknown) => (typeof v === "string" ? v : "");
        if (was || it.id !== at.item) (was ??= { rule: "another_item" }), (why = "failed");
        else if (it.state === "ARCHIVED") why = "moved";
        // Asked of the item as it is now, not as it was listed: a website taken off it gets nothing.
        else if (!itemSites(it.urls).some((x) => onSite(site, x))) why = "none";
        else if (part !== "code") {
          value = text(fields.find((f) => f?.purpose === (part === "password" ? "PASSWORD" : "USERNAME"))?.value);
          if (!value) why = part === "password" ? "no_password" : "failed";
        } else {
          const otp = fields.filter((f) => f?.type === "OTP");
          value = text(otp.find((f) => text(f.totp))?.totp).trim();
          if (!value && otp.length) {
            // The item has one, and this `op` didn't put its code in the JSON: asked for by its documented flag.
            r = await call([...args, "--otp"]);
            was = said(r);
            value = was ? "" : r.out.trim();
            why = was && (was.gone ? "moved" : was.problem);
          }
          if (!value) why ??= "no_code";
        }
      }
      r.out = "";
      if (was?.problem === "limit") noteLimit(r);
      // Removed, changed or given to another sign-in while 1Password was answering: nothing of it is used.
      const then = store.pointer(handle);
      const same = store.onePassword()?.token === s.token && then?.item === at.item && then.vault === at.vault;
      if (value && part !== "username") seen.add(value);
      if (value && !same) (value = ""), (why = "moved");
      lastFill = { part, ...(value ? {} : { why: why ?? "failed" }), ...(was ? { rule: was.rule } : {}), code: r.code, ms: now() - from };
      if (value) {
        misses.delete(key);
        if (store.onePassword()?.problem) store.onePasswordProblem(undefined);
        return value;
      }
      why ??= "failed";
      misses.set(key, { why, until: now() + MISS_MS });
      isStale = true;
      if (same && was?.problem) store.onePasswordProblem(was.problem);
      throw new OnePasswordError(why);
    },
    retry: () => void (misses.clear(), (triedAt = -Infinity)),
    async whyNot(site) {
      if (!store.onePassword()) return undefined;
      await api.fresh();
      const s = store.onePassword();
      if (!s) return undefined;
      const has = store.signinsOn((x) => onSite(site, x));
      if (has.some((x) => x !== "onepassword")) return undefined; // one saved here serves it
      const problem = api.view().problem;
      if (problem) return problem;
      return has.length ? undefined : "none";
    },
    remove() {
      connecting?.abort();
      connecting = undefined;
      misses.clear();
      lastCheck = lastFill = undefined;
      store.dropOnePassword();
    },
    scrub: (text) => seen.scrub(text),
  };
  return api;
}
