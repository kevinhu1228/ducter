// D1156 (issue #895, design/autofill.md §6b): sign-ins that stay in 1Password. A saved sign-in may
// be a pointer (its site, user name and op:// reference); the password is read at the moment of the
// fill, by 1Password's own `op` command with a service account's token, typed, and let go of.
//
// What this file holds to, whatever happens:
//   - the token goes only into the environment of that one `op` process: never its arguments, a log,
//     the Log, a client or a model;
//   - `op`'s own output never leaves here: an error is one of a few codes (OnePasswordWhy), never its text;
//   - one item is read, for one part of it; `op`'s own cache is off, so nothing is kept between reads;
//   - every call has a limit;
//   - Ducter never installs `op`: it says the one line that does.
//
// The commands and flags are 1Password's documented ones (www.1password.dev/cli/reference, read
// 2026-12-25): `op vault list`, `op item list --vault --categories Login`, `op read -n op://…`,
// `op item get <id> --vault <id> --otp`. The JSON's urls and additional_information (the user name) are as
// 1Password's own op-js types them. Not yet run against the real service.
import { createHmac, randomBytes } from "node:crypto";
import type { OnePasswordProblem, OnePasswordView, OnePasswordWhy } from "@ducter/protocol/src/saved.ts";
import { onSite, siteOf } from "@ducter/protocol/src/saved.ts";
import { killTree, spawnNow, whichNow } from "@ducter/protocol/src/which.ts";
import type { SavedStore } from "./store.ts";

export const OP_PAGE = "https://www.1password.dev/cli/get-started";
/** One value: a person is waiting on the page. A list of a big vault takes longer. */
export const OP_READ_MS = 20_000;
export const OP_LIST_MS = 30_000;
/** How long a tool's answer waits for a fresh list before it goes with the one it has. */
const LOOK_WAIT_MS = 8_000;
/** The list is read again when it is older than this and somebody looks (1Password counts requests by the day). */
export const RETRY_MS = 30_000;
const LOOK_EVERY_MS = 10 * 60_000;
/** The first `op` that takes a service account (its docs). */
const OP_MIN = [2, 18];

export interface OpResult {
  code: number | null;
  out: string;
  err: string;
  /** `op` isn't on this computer. */
  missing?: boolean;
  /** It was stopped at its limit. */
  timedOut?: boolean;
}
/** Runs `op` once. A test's fake takes its place. */
export interface Op {
  here(): boolean;
  run(args: string[], o: { token?: string; timeoutMs: number }): Promise<OpResult>;
}

/** What `op` may see of Ducter's environment: where things are and how to reach the network; none of the person's OP_*. */
const PASSED = /^(?:PATH|HOME|USER|LOGNAME|TMPDIR|TMP|TEMP|LANG|LC_ALL|XDG_[A-Z_]+|HTTPS?_PROXY|ALL_PROXY|NO_PROXY|SSL_CERT_(?:FILE|DIR)|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|PATHEXT|APPDATA|LOCALAPPDATA|PROGRAMDATA|USERPROFILE)$/i;

export function opEnv(env: Record<string, string | undefined>, token?: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) if (v !== undefined && PASSED.test(k)) out[k] = v;
  return { ...out, OP_CACHE: "false", OP_BIOMETRIC_UNLOCK_ENABLED: "false", ...(token ? { OP_SERVICE_ACCOUNT_TOKEN: token } : {}) };
}

export function realOp(env: Record<string, string | undefined> = process.env): Op {
  return {
    here: () => !!whichNow("op", env),
    async run(args, o) {
      const path = whichNow("op", env);
      if (!path) return { code: null, out: "", err: "", missing: true };
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const p = spawnNow([path, ...args], { env: opEnv(env, o.token), stdin: "ignore", stdout: "pipe", stderr: "pipe" });
        const done = Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]).then(([out, err, code]): OpResult => ({ code, out, err }));
        done.catch(() => {});
        const late = new Promise<OpResult>((r) => {
          timer = setTimeout(() => (killTree(p), r({ code: null, out: "", err: "", timedOut: true })), o.timeoutMs);
        });
        return await Promise.race([done, late]);
      } catch {
        return { code: null, out: "", err: "" }; // couldn't start: said as a failure, never with its text
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** The one line that installs `op` on this computer, from 1Password's own page; none when only the page fits. */
export function installLine(o: { platform?: string; arch?: string; which?: (cmd: string) => unknown } = {}): string | undefined {
  const platform = o.platform ?? process.platform;
  const which = o.which ?? ((c: string) => whichNow(c));
  if (platform === "darwin") return "brew install 1password-cli";
  if (platform === "win32") return "winget install 1password-cli";
  if (platform !== "linux") return undefined;
  const arch = o.arch ?? process.arch;
  if (which("apt") && (arch === "x64" || arch === "arm64")) {
    const a = arch === "x64" ? "amd64" : "arm64";
    return `curl -fsSLO https://downloads.1password.com/linux/debian/${a}/stable/1password-cli-${a}-latest.deb && sudo apt install ./1password-cli-${a}-latest.deb`;
  }
  if (which("dnf") && (arch === "x64" || arch === "arm64")) {
    const a = arch === "x64" ? "x86_64" : "aarch64";
    return `sudo dnf install https://downloads.1password.com/linux/rpm/stable/${a}/1password-cli-latest.${a}.rpm`;
  }
  return undefined;
}

/** What went wrong with 1Password, as one of the problems it can have. undefined: `op` answered and it isn't about the whole. */
export function problemOf(r: OpResult): OnePasswordProblem | undefined {
  if (r.missing) return "not_installed";
  if (r.timedOut) return "slow";
  if (r.code === 0) return undefined;
  const e = r.err.toLowerCase();
  if (/too many requests|rate.?limit/.test(e)) return "limit";
  if (/no such host|dial tcp|connection (?:refused|reset)|network is (?:unreachable|down)|no route to host|tls handshake|x509|i\/o timeout|deadline exceeded|temporary failure in name|proxyconnect/.test(e)) return "unreachable";
  if (/unknown (?:flag|shorthand|command)|no accounts? configured|not currently signed in/.test(e)) return "old";
  if (/unauthori[sz]ed|(?:not|aren't) authori[sz]ed|forbidden|\b40[13]\b|sacredentials|sac?credentials|service account.*(?:deleted|revoked|expired|invalid|suspended)|token.*(?:invalid|expired|revoked)|invalid.*token|credentials/.test(e)) return "token";
  return "failed";
}

/** What a list of a vault says about one sign-in. */
export interface FoundSignIn {
  vault: string;
  item: string;
  title: string;
  username: string;
  sites: string[];
}

/** An item's websites a fill may trust: a real host with a dot (or this machine's own), from an http(s) address. */
export function itemSites(urls: unknown): string[] {
  const list = Array.isArray(urls) ? (urls as { href?: unknown; primary?: unknown }[]) : [];
  const out: string[] = [];
  for (const u of [...list].sort((a, b) => Number(!!b?.primary) - Number(!!a?.primary))) {
    const href = String(u?.href ?? "").trim();
    if (!href || (/^[a-z][a-z0-9+.-]*:\/\//i.test(href) && !/^https?:\/\//i.test(href))) continue;
    const s = siteOf(href);
    if (!s || !(s.replace(/^\.+|\.+$/g, "").includes(".") || s === "localhost" || s.startsWith("["))) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

export class OnePasswordError extends Error {
  constructor(public why: OnePasswordWhy) {
    super(WHY_TEXT[why]);
  }
}

/** For a task: what happened, in Ducter's words (never `op`'s). */
export const WHY_TEXT: Record<OnePasswordWhy, string> = {
  not_installed: "1Password's op command isn't installed on the home",
  old: "the op command on the home is too old for this",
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

export interface OnePassword {
  view(): OnePasswordView;
  /** Keep a token, once 1Password has answered to it. Throws OnePasswordError. */
  connect(token: string): Promise<void>;
  /** Read the list again (one at a time; a second caller waits on the same one). Never throws: the view says what went wrong. */
  look(): Promise<void>;
  /** Read it again if it is old, waiting a little at most. */
  fresh(): Promise<void>;
  /** One value of one sign-in, now. Throws OnePasswordError. */
  read(handle: string, part: "username" | "password" | "code"): Promise<string>;
  /** Why a sign-in on this site is the person's to do, when 1Password is connected; undefined when that says nothing. */
  whyNot(site: string): Promise<OnePasswordWhy | undefined>;
  remove(): void;
  scrub(text: string): string;
}

export function createOnePassword(o: { store: SavedStore; op?: Op; now?: () => number; platform?: string; readMs?: number; listMs?: number; lookWaitMs?: number }): OnePassword {
  const { store } = o;
  const op = o.op ?? realOp();
  const now = o.now ?? (() => Date.now());
  const readMs = o.readMs ?? OP_READ_MS;
  const listMs = o.listMs ?? OP_LIST_MS;
  const seen = new Fingerprints();
  let looking: Promise<void> | undefined;
  // The next `fresh` reads it whatever its age: a fill just missed, and the person may be mending it.
  let isStale = false;
  let triedAt = -Infinity;

  const json = async (token: string, args: string[]): Promise<unknown[]> => {
    const r = await op.run([...args, "--format", "json"], { token, timeoutMs: listMs });
    const p = problemOf(r);
    if (p) throw new OnePasswordError(p);
    try {
      const v = r.out.trim() ? JSON.parse(r.out) : [];
      if (v === null) return [];
      if (Array.isArray(v)) return v;
    } catch {
      // not JSON: said as a failure, never with its text
    }
    throw new OnePasswordError("failed");
  };
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const id = (v: unknown) => (/^[A-Za-z0-9]{1,64}$/.test(str(v)) ? str(v) : "");

  const itemsOf = async (token: string, vault: string) => (await json(token, ["item", "list", "--vault", vault, "--categories", "Login"])) as { id?: unknown; title?: unknown; urls?: unknown; additional_information?: unknown }[];

  const list = async (token: string): Promise<{ vaults: string[]; found: FoundSignIn[]; noSite: number }> => {
    const vaults = ((await json(token, ["vault", "list"])) as { id?: unknown; name?: unknown }[]).filter((v) => id(v?.id));
    const found: FoundSignIn[] = [];
    let noSite = 0;
    for (const v of vaults) {
      for (const it of await itemsOf(token, id(v.id))) {
        if (!id(it?.id)) continue;
        const sites = itemSites(it.urls);
        if (!sites.length) {
          noSite++;
          continue;
        }
        const user = str(it.additional_information);
        found.push({ vault: id(v.id), item: id(it.id), title: str(it.title), username: /^[—–-]?$/.test(user) ? "" : user.slice(0, 320), sites });
      }
    }
    return { vaults: vaults.map((v) => str(v.name) || id(v.id)), found, noSite };
  };
  const whyOf = (e: unknown): OnePasswordProblem => (e instanceof OnePasswordError ? (e.why as OnePasswordProblem) : "failed");

  const api: OnePassword = {
    view() {
      const s = store.onePassword();
      const install = installLine(o.platform ? { platform: o.platform } : {});
      const here = op.here();
      const signins = store.view().items.filter((x) => x.in === "onepassword").length;
      return {
        on: !!s,
        op: here,
        ...(install ? { install } : {}),
        page: OP_PAGE,
        ...(s ? { vaults: s.vaults, count: signins, noSite: s.noSite, lookedAt: s.lookedAt } : {}),
        ...(s && !here ? { problem: "not_installed" as const } : s?.problem ? { problem: s.problem } : {}),
      };
    },
    async connect(token) {
      const v = await op.run(["--version"], { timeoutMs: readMs });
      const p = problemOf(v);
      if (p) throw new OnePasswordError(p);
      const [major = 0, minor = 0] = (/(\d+)\.(\d+)/.exec(v.out)?.slice(1) ?? []).map(Number);
      if (major < OP_MIN[0]! || (major === OP_MIN[0] && minor < OP_MIN[1]!)) throw new OnePasswordError("old");
      const got = await list(token);
      store.keepOnePassword({ token, ...got, lookedAt: new Date(now()).toISOString() });
      isStale = false;
    },
    look() {
      return (looking ??= (async () => {
        const token = store.onePassword()?.token;
        if (!token) return;
        triedAt = now();
        try {
          const got = await list(token);
          // Removed, or another token pasted, while 1Password was answering: that answer is for nobody.
          if (store.onePassword()?.token !== token) return;
          store.keepOnePassword({ token, ...got, lookedAt: new Date(now()).toISOString() });
        } catch (e) {
          if (store.onePassword()?.token === token) store.onePasswordProblem(whyOf(e));
        }
        isStale = false;
      })().finally(() => (looking = undefined)));
    },
    async fresh() {
      const s = store.onePassword();
      if (!s) return;
      const age = now() - Date.parse(s.lookedAt);
      const since = now() - triedAt;
      // At its daily limit, asking again only keeps it there.
      if (s.problem === "limit" && since < LOOK_EVERY_MS) return;
      if (!isStale) {
        // Another problem may have passed by itself (the network came back): asked again, at most twice a minute.
        if (s.problem ? since < RETRY_MS : age >= 0 && age < LOOK_EVERY_MS) return;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([api.look(), new Promise((r) => (timer = setTimeout(r, o.lookWaitMs ?? LOOK_WAIT_MS)))]);
      clearTimeout(timer);
    },
    async read(handle, part) {
      const token = store.onePassword()?.token;
      const at = store.pointer(handle);
      if (!token || !at) throw new OnePasswordError("moved");
      const args = part === "code" ? ["item", "get", at.item, "--vault", at.vault, "--otp"] : ["read", "--no-newline", `op://${at.vault}/${at.item}/${part}`];
      const r = await op.run(args, { token, timeoutMs: readMs });
      const value = r.code === 0 ? (part === "password" ? r.out : r.out.trim()) : "";
      if (value) {
        if (part !== "username") seen.add(value);
        // Removed or changed while 1Password was answering: nothing of it is used.
        if (store.onePassword()?.token !== token || !store.pointer(handle)) throw new OnePasswordError("moved");
        if (store.onePassword()?.problem) store.onePasswordProblem(undefined);
        return value;
      }
      let why: OnePasswordWhy | undefined = problemOf(r);
      if (!why || why === "failed") {
        // Its words for a missing item or field aren't documented, so the vault itself is asked: it can't
        // be read either (say that), the item isn't there, or it is there without this part.
        why = await itemsOf(token, at.vault).then(
          (items): OnePasswordWhy => (items.some((x) => id(x?.id) === at.item) ? (part === "code" ? "no_code" : "no_password") : "moved"),
          whyOf,
        );
      }
      isStale = true;
      if (why !== "moved" && why !== "no_code" && why !== "no_password" && store.onePassword()?.token === token) store.onePasswordProblem(why as OnePasswordProblem);
      throw new OnePasswordError(why);
    },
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
      store.dropOnePassword();
    },
    scrub: (text) => seen.scrub(text),
  };
  return api;
}
