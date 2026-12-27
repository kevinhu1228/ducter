// 密码和银行卡 / Passwords & cards (Autofill in code)'s store (D191, design/autofill.md): the owner's saved sign-ins, cards and
// details, on the home only, one encrypted file per persona (<dataDir>/saved/<persona>.enc,
// AES-256-GCM, the key apart from it: key.ts). Nothing here is ever logged, sent to a client in
// clear or put in a model's context: views carry names, handles, the last four digits and the
// details the owner lets Ducter read. Secrets leave only through `secret()`, which the browser's
// fill (fill.ts) calls to type one value into one field, and (D233) `grantsFor()`, which writes a
// task's key file (keys.ts).
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  cardBrand,
  cardLabel,
  DETAIL_CLASS,
  DETAIL_KEYS,
  digits,
  luhn,
  onSite,
  KEY_ENV,
  KEY_ENV_DENIED,
  siteOf,
  type DetailKey,
  type DetailView,
  type KeyView,
  type OnePasswordProblem,
  type ProxyView,
  type SavedInput,
  type SavedUse,
  type SavedView,
} from "@ducter/protocol/src/saved.ts";
import { exitAddress, exitProxyKey, parseExitAddress } from "@ducter/protocol/src/browser-exit.ts";
import { HIDDEN, redactWith } from "@ducter/protocol/src/redact.ts";
import { keySource, type KeptIn, type KeySource } from "./key.ts";

interface SignIn {
  id: string;
  handle: string;
  site: string;
  username: string;
  password: string;
  label?: string;
  addedAt: string;
  usedAt?: string;
  okSites: string[];
  /** D1191: the apps on a phone the owner said OK to (appKey). */
  okApps?: string[];
  /** D1156: 在 1Password 里 / In 1Password: where it is there; `password` is then always empty. sites: every website the item names. */
  op?: { vault: string; item: string; sites: string[] };
}

/** D1156: 1Password's service account, and what its vaults last said. The token is kept as a card number is. */
export interface KeptOnePassword {
  token: string;
  /** Where the `op` the person connected with is: another one is run only after they say so. */
  op?: string;
  vaults: string[];
  noSite: number;
  lookedAt: string;
  problem?: OnePasswordProblem;
}

interface Card {
  id: string;
  handle: string;
  label?: string;
  name: string;
  number: string;
  expMonth: number;
  expYear: number;
  postcode?: string;
  addedAt: string;
  usedAt?: string;
  paidSites: string[];
  /** D1191: the apps it paid in (appKey): only for "first payment here", never a permission. */
  okApps?: string[];
}

interface Detail {
  value: string;
  okSites: string[];
  okApps?: string[];
  usedAt?: string;
}

/** D233: 密钥 / Keys: a key a task reads from an environment variable. */
interface Key {
  id: string;
  env: string;
  name: string;
  value: string;
  addedAt: string;
  usedAt?: string;
}

/** D840: 出口的密码 / an Exit's password, under its proxy's host:port. Chrome can't send a socks5 password. */
interface ProxyItem {
  id: string;
  scheme: "http" | "https" | "socks5";
  host: string;
  port: number;
  username: string;
  password: string;
  addedAt: string;
  usedAt?: string;
}

/**
 * D233: a key given to one task, until the task ends. keyId: a kept key (its value is read from
 * there, so an edit or a removal reaches the task too); value: one given just this once (kept
 * nowhere else, gone with the grant).
 */
export interface Grant {
  taskId: string;
  env: string;
  keyId?: string;
  value?: string;
  at: string;
}

interface Vault {
  v: 1;
  signins: SignIn[];
  cards: Card[];
  details: Partial<Record<DetailKey, Detail>>;
  uses: SavedUse[];
  keys: Key[];
  grants: Grant[];
  /** D840: 出口的密码 / Exit passwords (absent from a vault before it). */
  proxies?: ProxyItem[];
  /** D233: 让任务向我要密钥 / Let tasks ask me for keys; absent = on. */
  askKeys?: boolean;
  /** D1156: 从 1Password 用 / Use from 1Password; absent: not connected. */
  onepassword?: KeptOnePassword;
}

const empty = (): Vault => ({ v: 1, signins: [], cards: [], details: {}, uses: [], keys: [], grants: [], proxies: [] });

/** D233: a key's hint per D152: a recognisable head ("dop_v1_") then ••••••; none for a key without one. */
export function keyHint(value: string): string | undefined {
  let head: string | undefined;
  redactWith(value, (k) => {
    if (k.kind === "prefixed" && head === undefined && value.startsWith(k.head)) head = k.head;
    return undefined;
  }, { strict: true });
  return head ? `${head}${HIDDEN}` : undefined;
}

/** The longest name a sign-in or a card goes by (D875): the form stops there, and a row
 *  shows it on one line, cut with an ellipsis, the whole name in its tooltip and the form. */
export const LABEL_MAX = 40;
const labelOf = (l: string) => [...l.trim()].slice(0, LABEL_MAX).join("").trim();

/** D233: a key's variable name, checked. */
export function checkEnv(raw: unknown): string {
  const env = String(raw ?? "").trim();
  if (!KEY_ENV.test(env)) throw new SavedError("invalid", "a key's name is an environment variable in capitals, like DO_TOKEN", "key_env");
  if (KEY_ENV_DENIED.test(env)) throw new SavedError("invalid", `${env} changes how a shell or a program starts, so it can't hold a key; use another name (like ${env.replace(/^_+/, "")}_KEY)`, "key_env_denied", env);
  return env;
}
const USES_KEPT = 300;

/** What a handle names, with its secrets: for the fill only. */
export type Resolved =
  | { kind: "signin"; handle: string; label: string; site: string; item: SignIn }
  | { kind: "card"; handle: string; label: string; item: Card }
  | { kind: "detail"; handle: string; label: string; key: DetailKey; item: Detail }
  | { kind: "proxy"; handle: string; label: string; item: ProxyItem };

/** The parts a fill may name, per kind. */
export const SIGNIN_PARTS = ["username", "password"] as const;
export const CARD_PARTS = ["number", "exp", "exp_month", "exp_year", "cvc", "name", "postcode"] as const;

/** Settings pass 9: the check a put failed, so each client says it in the person's language at the field. */
export type SavedErrorCode = import("@ducter/protocol").SavedErrorCode;

export class SavedError extends Error {
  constructor(
    public reason: "invalid" | "not_found" | "failed",
    message: string,
    /** Settings pass 9: which check failed, for the clients' own words (SavedErrorCode). */
    public code?: SavedErrorCode,
    /** The name the words carry (a key's variable name). */
    public arg?: string,
  ) {
    super(message);
  }
}

export interface SavedStore {
  keptIn: KeptIn;
  view(): { items: SavedView[]; details: DetailView[]; uses: SavedUse[]; keys: KeyView[]; proxies: ProxyView[]; askKeys: boolean };
  put(input: SavedInput, now?: Date): SavedView | DetailView[] | KeyView | ProxyView;
  /** D233: the kept key a task may read under this variable. */
  keyFor(env: string): KeyView | undefined;
  /** D233: give a key to a task (a kept one by id, or a value just this once) and list the use. */
  grant(o: { taskId: string; env: string; keyId?: string; value?: string; task?: string; name: string }, now?: Date): void;
  /** D233: the keys a task was given, with their values: for its key file only. */
  grantsFor(taskId: string): { env: string; value: string }[];
  /** D233: every task holding a key. */
  grantedTasks(): string[];
  /** D233: a task ended: what it was given goes (a once value with it). */
  endGrants(taskId: string): void;
  askKeys(): boolean;
  setAskKeys(on: boolean): void;
  /** D233: every key value (kept or given once), to keep out of the Log. */
  keyValues(): string[];
  /** D840: the saved Exit password for a proxy (its host:port), for the computer that runs Chrome only. */
  proxyPassword(proxyKey: string): string | undefined;
  /** D840: whether a password is kept for this proxy (its host:port), for its card. */
  proxyKept(proxyKey: string): boolean;
  /** D1156: the kept 1Password token and what it last saw: for onepassword.ts only, never a client or a model. */
  onePassword(): KeptOnePassword | undefined;
  /** D1156: keep a token that answered, with the vaults' sign-ins as pointers (new ones added, gone ones dropped, OKs kept). */
  keepOnePassword(o: Omit<KeptOnePassword, "problem"> & { found: { vault: string; item: string; title: string; username: string; sites: string[] }[] }): void;
  onePasswordProblem(p: OnePasswordProblem | undefined): void;
  /** D1156: the person said to run the `op` at this path. */
  onePasswordOp(path: string): void;
  /** D1156: forget the token and every pointer. */
  dropOnePassword(): void;
  /** D1156: where a sign-in is in 1Password; undefined for one kept here. */
  pointer(handle: string): { vault: string; item: string } | undefined;
  /** D1156: where each sign-in for a site is kept (its sites tested by `on`). */
  signinsOn(on: (site: string) => boolean): ("here" | "onepassword")[];
  remove(id: string): void;
  forgetSite(id: string, site: string): void;
  resolve(handle: string): Resolved | undefined;
  /** One value to type into one field. */
  secret(handle: string, part?: string): string;
  /** page: the site it is on, when the form is another site's in a frame there (D1186): an OK for that pair alone. */
  okOn(handle: string, site: string, page?: string): boolean;
  /** A sign-in is allowed by its own id too: true only when the handle still names that one, and it is still for that site. */
  allow(handle: string, site: string, id?: string, page?: string): boolean;
  paidOn(handle: string, site: string): boolean;
  /** D1191: the same per app on a phone, by its key (appKey). A sign-in is allowed by its own id too. */
  okInApp(handle: string, app: string): boolean;
  allowApp(handle: string, app: string, id?: string): boolean;
  record(use: Omit<SavedUse, "at"> & { at?: string }): void;
  /** Every saved value long enough to scrub from what a model reads (D191: belt and braces). */
  scrubList(): string[];
  onChange(fn: () => void): () => void;
}

/** An OK for one site's form on another's page, among the sites said OK to. */
const inPage = (site: string, page: string) => `${site} on ${page}`;

const DETAIL_LABEL: Record<DetailKey, string> = {
  name: "Full name",
  email: "Email",
  phone: "Phone",
  address: "Home address",
  birthday: "Date of birth",
  passport_number: "Passport number",
  passport_country: "Passport country",
  passport_expiry: "Passport expiry",
  known_traveler: "Known traveler number",
  loyalty: "Loyalty numbers",
  seat: "Seat",
  meal: "Meal",
};

export function detailLabel(k: DetailKey): string {
  return DETAIL_LABEL[k];
}

const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);
const exp2 = (m: number, y: number) => `${String(m).padStart(2, "0")}/${String(y % 100).padStart(2, "0")}`;

export function openSaved(o: { dataDir: string; persona: string; key?: KeySource; platform?: string; env?: Record<string, string | undefined> }): SavedStore {
  const dir = join(o.dataDir, "saved");
  const path = join(dir, `${o.persona.replace(/[^A-Za-z0-9_-]+/g, "_") || "default"}.enc`);
  const key = o.key ?? keySource({ dataDir: o.dataDir, dir, ...(o.platform ? { platform: o.platform } : {}), ...(o.env ? { env: o.env } : {}) });
  const fns = new Set<() => void>();
  let cache: Vault | undefined;

  const load = (): Vault => {
    if (cache) return cache;
    if (!existsSync(path)) return (cache = empty());
    const k = key.get(false);
    if (!k) throw new SavedError("failed", "the Autofill key is missing, so what was saved can't be opened");
    const f = JSON.parse(readFileSync(path, "utf8")) as { v: 1; iv: string; tag: string; data: string };
    const d = createDecipheriv("aes-256-gcm", k, Buffer.from(f.iv, "base64"));
    d.setAuthTag(Buffer.from(f.tag, "base64"));
    const plain = Buffer.concat([d.update(Buffer.from(f.data, "base64")), d.final()]).toString("utf8");
    const v = JSON.parse(plain) as Vault;
    // A vault from before D233 has no keys or grants; before D840, no proxy passwords.
    return (cache = { ...empty(), ...v, keys: v.keys ?? [], grants: v.grants ?? [], proxies: v.proxies ?? [] });
  };

  const save = (v: Vault) => {
    const k = key.get(true)!;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", k, iv);
    const data = Buffer.concat([c.update(JSON.stringify(v), "utf8"), c.final()]);
    const body = JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") });
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, body, { mode: 0o600 });
    renameSync(tmp, path);
    chmodSync(path, 0o600);
    cache = v;
    fns.forEach((f) => f());
  };

  const signinView = (s: SignIn): SavedView => ({
    id: s.id,
    handle: s.handle,
    kind: "signin",
    label: s.label || s.site,
    site: s.site,
    username: s.username,
    addedAt: s.addedAt,
    ...(s.usedAt ? { usedAt: s.usedAt } : {}),
    okSites: [...s.okSites],
    ...(s.op ? { in: "onepassword" as const, sites: [...s.op.sites] } : {}),
  });
  const cardView = (c: Card): SavedView => {
    const brand = cardBrand(c.number);
    const last4 = c.number.slice(-4);
    return {
      id: c.id,
      handle: c.handle,
      kind: "card",
      label: c.label || cardLabel(brand, last4),
      brand,
      last4,
      exp: exp2(c.expMonth, c.expYear),
      name: c.name,

      addedAt: c.addedAt,
      ...(c.usedAt ? { usedAt: c.usedAt } : {}),
      okSites: [...c.paidSites],
    };
  };
  const detailView = (k: DetailKey, d: Detail | undefined): DetailView => {
    const read = DETAIL_CLASS[k] === "read";
    const v = d?.value ?? "";
    return {
      key: k,
      handle: `me.${k}`,
      kept: !!v,
      ...(v && read ? { value: v } : {}),
      ...(v && !read && (k === "passport_number" || k === "known_traveler") && v.length > 4 ? { hint: `•••${v.slice(-3)}` } : {}),
      ...(d?.okSites.length ? { okSites: [...d.okSites] } : {}),
    };
  };

  const proxyView = (p: ProxyItem): ProxyView => ({
    id: p.id,
    kind: "proxy",
    handle: `proxy:${exitProxyKey(p)}`,
    address: exitAddress(p),
    host: p.host,
    port: p.port,
    username: p.username,
    addedAt: p.addedAt,
    ...(p.usedAt ? { usedAt: p.usedAt } : {}),
  });

  const keyView = (k: Key): KeyView => {
    const hint = keyHint(k.value);
    return { id: k.id, kind: "key", handle: `key:${k.env}`, env: k.env, name: k.name, ...(hint ? { hint } : {}), addedAt: k.addedAt, ...(k.usedAt ? { usedAt: k.usedAt } : {}) };
  };
  /** A pasted key keeps its own characters; only the line breaks and spaces around it go. */
  const keyValue = (raw: unknown) => String(raw ?? "").replace(/^\s+|\s+$/g, "");

  const unique = (v: Vault, base: string) => {
    const taken = new Set([...v.signins.map((s) => s.handle), ...v.cards.map((c) => c.handle)]);
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) if (!taken.has(`${base}#${n}`)) return `${base}#${n}`;
  };

  const store: SavedStore = {
    keptIn: key.keptIn,
    view() {
      const v = load();
      return {
        items: [...v.signins.map(signinView), ...v.cards.map(cardView)],
        details: DETAIL_KEYS.map((k) => detailView(k, v.details[k])),
        uses: [...v.uses].reverse(),
        keys: v.keys.map(keyView),
        proxies: (v.proxies ?? []).map(proxyView),
        askKeys: v.askKeys !== false,
      };
    },
    put(input, now = new Date()) {
      const v = structuredClone(load());
      const at = now.toISOString();
      if (input.kind === "key") {
        const env = checkEnv(input.env);
        const name = String(input.name ?? "").trim().slice(0, 120) || env;
        const value = keyValue(input.value);
        if (value.length > 16_384) throw new SavedError("invalid", "that key is too long to keep", "key_long");
        if (/[\r\n\0]/.test(value)) throw new SavedError("invalid", "a key is one line: paste just the key", "key_line");
        // An edit by id, or the key already kept under this name (one value per variable).
        const was = input.id ? v.keys.find((k) => k.id === input.id) : v.keys.find((k) => k.env === env);
        if (input.id && !was) throw new SavedError("not_found", "that key is gone");
        if (!was && !value) throw new SavedError("invalid", "paste the key to keep it", "key_missing");
        if (was && was.env !== env && v.keys.some((k) => k.env === env && k.id !== was.id)) throw new SavedError("invalid", `a key named ${env} is kept already`, "key_taken", env);
        const k: Key = was ? { ...was, env, name, ...(value ? { value } : {}) } : { id: newId(), env, name, value, addedAt: at };
        v.keys = was ? v.keys.map((x) => (x.id === was.id ? k : x)) : [...v.keys, k];
        // Renamed: a task holding it under the old name keeps it under the new one.
        if (was && was.env !== env) for (const g of v.grants) if (g.keyId === was.id) g.env = env;
        save(v);
        return keyView(k);
      }
      if (input.kind === "proxy") {
        const a = parseExitAddress(input.address);
        if (!a.ok) throw new SavedError("invalid", a.problem === "socks5_password" ? "Chrome can't send a socks5 proxy's password" : a.problem === "password_in_address" ? "the address must not hold the password: keep it here instead" : "that proxy address doesn't look right", a.problem === "socks5_password" ? "proxy_socks5" : a.problem === "password_in_address" ? "proxy_password_in_address" : "proxy_address");
        const password = String(input.password ?? "");
        if (/[\r\n\0]/.test(password)) throw new SavedError("invalid", "a password is one line", "password_line");
        if (password.length > 1024) throw new SavedError("invalid", "that password is too long to keep", "password_long");
        const was = input.id ? (v.proxies ?? []).find((x) => x.id === input.id) : (v.proxies ?? []).find((x) => exitProxyKey(x) === exitProxyKey(a.proxy));
        if (input.id && !was) throw new SavedError("not_found", "that Exit password is gone");
        if (!was && !password) throw new SavedError("invalid", "paste the password to keep it", "password_missing");
        if (!a.proxy.username) throw new SavedError("invalid", "the address needs a user name, as in http://me@proxy.example.com:8080", "proxy_user");
        const p: ProxyItem = was
          ? { ...was, scheme: a.proxy.scheme, host: a.proxy.host, port: a.proxy.port, username: a.proxy.username, ...(password ? { password } : {}) }
          : { id: newId(), scheme: a.proxy.scheme, host: a.proxy.host, port: a.proxy.port, username: a.proxy.username, password, addedAt: at };
        v.proxies = was ? (v.proxies ?? []).map((x) => (x.id === was.id ? p : x)) : [...(v.proxies ?? []), p];
        save(v);
        return proxyView(p);
      }
      if (input.kind === "signin") {
        const site = siteOf(input.site);
        const username = String(input.username ?? "").trim();
        const password = String(input.password ?? "");
        if (!site) throw new SavedError("invalid", "a sign-in needs its site (github.com)", "site_missing");
        if (!username) throw new SavedError("invalid", "a sign-in needs the user name or email", "user_missing");
        // An edit by id, or the sign-in already kept for this site and user name (D870: adding
        // it again changes that one, as a key's name or a proxy's address does, never a second row).
        // D1156: one in 1Password is never changed here, and never taken for the one being added.
        if (input.id && v.signins.some((s) => s.id === input.id && s.op)) throw new SavedError("invalid", "that sign-in is in 1Password: change it there");
        const was = input.id ? v.signins.find((s) => s.id === input.id) : v.signins.find((s) => !s.op && s.site === site && s.username.toLowerCase() === username.toLowerCase());
        if (input.id && !was) throw new SavedError("not_found", "that sign-in is gone");
        if (!was && !password) throw new SavedError("invalid", "a sign-in needs its password", "password_missing");
        const s: SignIn = was
          ? { ...was, site, username, ...(password ? { password } : {}), ...(input.label === undefined ? {} : labelOf(input.label) ? { label: labelOf(input.label) } : { label: undefined }) }
          : { id: newId(), handle: unique(v, `signin:${site}`), site, username, password, ...(input.label && labelOf(input.label) ? { label: labelOf(input.label) } : {}), addedAt: at, okSites: [] };
        // A sign-in moved to another site keeps no OK from the old one.
        if (was && was.site !== site) (s.okSites = []), delete s.okApps, (s.handle = unique({ ...v, signins: v.signins.filter((x) => x.id !== was.id) }, `signin:${site}`));
        v.signins = was ? v.signins.map((x) => (x.id === was.id ? s : x)) : [...v.signins, s];
        save(v);
        return signinView(s);
      }
      if (input.kind === "card") {
        const was = input.id ? v.cards.find((c) => c.id === input.id) : undefined;
        if (input.id && !was) throw new SavedError("not_found", "that card is gone");
        const number = input.number ? digits(input.number) : was?.number ?? "";
        if (!luhn(number)) throw new SavedError("invalid", "that card number doesn't look right", "card_number");
        const expMonth = Math.trunc(Number(input.expMonth));
        let expYear = Math.trunc(Number(input.expYear));
        if (expYear < 100) expYear += 2000;
        if (!(expMonth >= 1 && expMonth <= 12) || !(expYear >= 2000 && expYear < 2100)) throw new SavedError("invalid", "the expiry date doesn't look right", "card_exp");
        if (expYear * 12 + expMonth < now.getUTCFullYear() * 12 + now.getUTCMonth() + 1) throw new SavedError("invalid", "that card has expired", "card_expired");
        // D191: the security code is never kept (PCI DSS 3.3.1.2; private research, 2026-11-11): each Go asks for it.
        const name = String(input.name ?? "").trim();
        if (!name) throw new SavedError("invalid", "a card needs the name on it", "card_name");
        const brand = cardBrand(number);
        const base: Card = was
          ? { ...was }
          : { id: newId(), handle: unique(v, `card:${brand}-${number.slice(-4)}`), name, number, expMonth, expYear, addedAt: at, paidSites: [] };
        const c: Card = { ...base, name, number, expMonth, expYear };
        // Settings pass 9: a field the form doesn't send is kept (the edit forms never sent the
        // name a card or sign-in goes by, and saving a new expiry wiped 招商银行信用卡); "" clears it.
        if (input.postcode?.trim()) c.postcode = input.postcode.trim();
        else if (input.postcode !== undefined) delete c.postcode;
        if (input.label && labelOf(input.label)) c.label = labelOf(input.label);
        else if (input.label !== undefined) delete c.label;
        if (was && was.number !== number) (c.paidSites = []), (c.handle = unique({ ...v, cards: v.cards.filter((x) => x.id !== was.id) }, `card:${brand}-${number.slice(-4)}`));
        v.cards = was ? v.cards.map((x) => (x.id === was.id ? c : x)) : [...v.cards, c];
        save(v);
        return cardView(c);
      }
      if (input.kind === "detail") {
        for (const [k, raw] of Object.entries(input.values ?? {})) {
          if (!(k in DETAIL_CLASS)) throw new SavedError("invalid", `unknown detail ${k}`);
          const value = String(raw ?? "").trim().slice(0, 500);
          const key = k as DetailKey;
          if (!value) delete v.details[key];
          else if (v.details[key]?.value !== value) v.details[key] = { value, okSites: [] };
        }
        save(v);
        return DETAIL_KEYS.map((k) => detailView(k, v.details[k]));
      }
      throw new SavedError("invalid", "unknown kind");
    },
    onePassword: () => load().onepassword,
    keepOnePassword({ found, ...kept }) {
      const v = structuredClone(load());
      const was = new Map(v.signins.flatMap((s) => (s.op ? [[`${s.op.vault}/${s.op.item}`, s] as const] : [])));
      v.signins = v.signins.filter((s) => !s.op);
      for (const f of found) {
        const site = f.sites[0]!;
        const label = labelOf(f.title);
        const old = was.get(`${f.vault}/${f.item}`);
        const s: SignIn = { ...(old ?? { id: newId(), handle: "", addedAt: kept.lookedAt, okSites: [] }), site, username: f.username, password: "", op: { vault: f.vault, item: f.item, sites: f.sites } };
        if (label) s.label = label;
        else delete s.label;
        // An OK holds only while the item still names that website.
        s.okSites = s.okSites.filter((x) => f.sites.some((y) => onSite(x, y)));
        if (old && old.site !== site) delete s.okApps;
        // The handle a brief may name stays while the item is for that site.
        if (!old || !f.sites.some((y) => s.handle.replace(/#\d+$/, "") === `signin:${y}`)) s.handle = unique({ ...v, signins: [...v.signins, ...[...was.values()].filter((x) => x !== old)] }, `signin:${site}`);
        v.signins.push(s);
      }
      v.onepassword = kept;
      save(v);
    },
    onePasswordProblem(p) {
      if (!load().onepassword || load().onepassword!.problem === p) return;
      const v = structuredClone(load());
      if (p) v.onepassword!.problem = p;
      else delete v.onepassword!.problem;
      save(v);
    },
    onePasswordOp(path) {
      const v = structuredClone(load());
      if (!v.onepassword) return;
      v.onepassword.op = path;
      save(v);
    },
    dropOnePassword() {
      const v = structuredClone(load());
      delete v.onepassword;
      v.signins = v.signins.filter((s) => !s.op);
      save(v);
    },
    pointer(handle) {
      const s = load().signins.find((x) => x.handle === handle);
      return s?.op ? { vault: s.op.vault, item: s.op.item } : undefined;
    },
    signinsOn(on) {
      return load().signins.flatMap((s) => ((s.op?.sites ?? [s.site]).some(on) ? [s.op ? ("onepassword" as const) : ("here" as const)] : []));
    },
    remove(id) {
      const v = structuredClone(load());
      if (v.signins.some((s) => s.id === id && s.op)) throw new SavedError("invalid", "that sign-in is in 1Password: take it out of the vault there");
      const k = id.replace(/^me\./, "") as DetailKey;
      if (k in DETAIL_CLASS) delete v.details[k];
      else {
        const n = v.signins.length + v.cards.length + v.keys.length + (v.proxies?.length ?? 0);
        v.signins = v.signins.filter((s) => s.id !== id);
        v.cards = v.cards.filter((c) => c.id !== id);
        v.keys = v.keys.filter((x) => x.id !== id);
        v.proxies = (v.proxies ?? []).filter((x) => x.id !== id);
        // D233: a removed key is gone from every task holding it too (their key files are rewritten).
        v.grants = v.grants.filter((g) => g.keyId !== id);
        if (v.signins.length + v.cards.length + v.keys.length + (v.proxies?.length ?? 0) === n) throw new SavedError("not_found", "nothing saved by that name");
      }
      save(v);
    },
    keyFor(env) {
      const k = load().keys.find((x) => x.env === env);
      return k ? keyView(k) : undefined;
    },
    grant(o, now = new Date()) {
      const v = structuredClone(load());
      const at = now.toISOString();
      const env = checkEnv(o.env);
      const kept = o.keyId ? v.keys.find((k) => k.id === o.keyId) : undefined;
      if (o.keyId && !kept) throw new SavedError("not_found", "that key is gone");
      const value = o.keyId ? undefined : keyValue(o.value);
      if (!o.keyId && !value) throw new SavedError("invalid", "paste the key to give it");
      if (value && /[\r\n\0]/.test(value)) throw new SavedError("invalid", "a key is one line: paste just the key");
      v.grants = [...v.grants.filter((g) => !(g.taskId === o.taskId && g.env === env)), { taskId: o.taskId, env, ...(kept ? { keyId: kept.id } : { value: value! }), at }];
      if (kept) kept.usedAt = at;
      v.uses.push({ at, handle: `key:${env}`, label: o.name, site: "", what: "given", taskId: o.taskId, ...(o.task ? { task: o.task } : {}), ...(kept ? {} : { once: true }) });
      if (v.uses.length > USES_KEPT) v.uses = v.uses.slice(-USES_KEPT);
      save(v);
    },
    grantsFor(taskId) {
      const v = load();
      return v.grants.flatMap((g) => {
        if (g.taskId !== taskId) return [];
        const value = g.keyId ? v.keys.find((k) => k.id === g.keyId)?.value : g.value;
        return value ? [{ env: g.env, value }] : [];
      });
    },
    grantedTasks() {
      return [...new Set(load().grants.map((g) => g.taskId))];
    },
    endGrants(taskId) {
      const v = load();
      if (!v.grants.some((g) => g.taskId === taskId)) return;
      const w = structuredClone(v);
      w.grants = w.grants.filter((g) => g.taskId !== taskId);
      save(w);
    },
    askKeys: () => load().askKeys !== false,
    setAskKeys(on) {
      const v = structuredClone(load());
      if (on) delete v.askKeys;
      else v.askKeys = false;
      save(v);
    },
    keyValues() {
      if (!existsSync(path) && !cache) return [];
      const v = load();
      return [...new Set([...(v.onepassword ? [v.onepassword.token] : []), ...v.keys.map((k) => k.value), ...v.grants.flatMap((g) => (g.value ? [g.value] : []))])];
    },
    proxyPassword(key) {
      const p = (load().proxies ?? []).find((x) => exitProxyKey(x) === key);
      if (!p) return undefined;
      const w = structuredClone(load());
      const hit = (w.proxies ?? []).find((x) => x.id === p.id);
      if (hit && !hit.usedAt) (hit.usedAt = new Date().toISOString()), save(w);
      return p.password;
    },
    proxyKept(key) {
      return (load().proxies ?? []).some((x) => exitProxyKey(x) === key);
    },
    forgetSite(id, site) {
      const v = structuredClone(load());
      const s = siteOf(site);
      const k = id.replace(/^me\./, "") as DetailKey;
      for (const x of v.signins) if (x.id === id) x.okSites = x.okSites.filter((y) => y !== s);
      for (const x of v.cards) if (x.id === id) x.paidSites = x.paidSites.filter((y) => y !== s);
      if (k in DETAIL_CLASS && v.details[k]) v.details[k]!.okSites = v.details[k]!.okSites.filter((y) => y !== s && !y.startsWith(inPage(s, "")));
      save(v);
    },
    resolve(handle) {
      const h = String(handle ?? "").trim();
      const v = load();
      if (h.startsWith("me.")) {
        const key = h.slice(3) as DetailKey;
        const d = v.details[key];
        if (!(key in DETAIL_CLASS) || !d) return undefined;
        return { kind: "detail", handle: h, label: DETAIL_LABEL[key], key, item: d };
      }
      const s = v.signins.find((x) => x.handle === h);
      if (s) return { kind: "signin", handle: h, label: s.username ? `${s.label || s.site} (${s.username})` : s.label || s.site, site: s.site, item: s };
      const c = v.cards.find((x) => x.handle === h);
      if (c) return { kind: "card", handle: h, label: c.label || cardLabel(cardBrand(c.number), c.number.slice(-4)), item: c };
      const p = (v.proxies ?? []).find((x) => `proxy:${exitProxyKey(x)}` === h);
      if (p) return { kind: "proxy", handle: h, label: `Exit ${exitProxyKey(p)}`, item: p };
      return undefined;
    },
    secret(handle, part) {
      const r = store.resolve(handle);
      if (!r) throw new SavedError("not_found", `nothing saved as ${handle}`);
      if (r.kind === "detail") return r.item.value;
      if (r.kind === "proxy") {
        if (part === "password" || !part) return r.item.password;
        throw new SavedError("invalid", `a proxy password fills password, not ${part}`);
      }
      if (r.kind === "signin") {
        if (part === "password") {
          if (r.item.op) throw new SavedError("not_found", "that password is in 1Password, never kept here");
          return r.item.password;
        }
        if (part === "username" || !part) return r.item.username;
        throw new SavedError("invalid", `a sign-in fills username or password, not ${part}`);
      }
      const c = r.item;
      switch (part ?? "number") {
        case "number":
          return c.number;
        case "exp":
          return exp2(c.expMonth, c.expYear);
        case "exp_month":
          return String(c.expMonth).padStart(2, "0");
        case "exp_year":
          return String(c.expYear);
        case "cvc":
          throw new SavedError("not_found", "the security code is never kept: it comes with the owner's Go");
        case "name":
          return c.name;
        case "postcode":
          if (!c.postcode) throw new SavedError("not_found", "no postcode is kept for this card");
          return c.postcode;
      }
      throw new SavedError("invalid", `a card fills ${CARD_PARTS.join(", ")}, not ${part}`);
    },
    okOn(handle, site, page) {
      const r = store.resolve(handle);
      const s = siteOf(site);
      if (!r || !s) return false;
      if (r.kind === "detail") return DETAIL_CLASS[r.key] === "read" || r.item.okSites.includes(page ? inPage(s, page) : s);
      if (r.kind === "signin") return r.item.okSites.includes(s);
      return false; // a card: every payment asks
    },
    allow(handle, site, id, page) {
      const v = structuredClone(load());
      const s = siteOf(site);
      if (!s) return false;
      const add = (list: string[]) => (list.includes(s) ? list : [...list, s]);
      if (handle.startsWith("me.")) {
        const d = v.details[handle.slice(3) as DetailKey];
        if (!d) return false;
        d.okSites = page ? [...new Set([...d.okSites, inPage(s, page)])] : add(d.okSites);
      } else if (handle.startsWith("signin:")) {
        // D1156: a handle is given to another sign-in once its own is gone. The OK was for one of them.
        const x = v.signins.find((y) => y.handle === handle && y.id === id);
        if (!x || !(x.op?.sites ?? [x.site]).some((y) => onSite(s, y))) return false;
        x.okSites = add(x.okSites);
      } else {
        const x = v.cards.find((y) => y.handle === handle);
        if (!x) return false;
        x.paidSites = add(x.paidSites);
      }
      save(v);
      return true;
    },
    paidOn(handle, site) {
      const r = store.resolve(handle);
      return r?.kind === "card" && r.item.paidSites.includes(siteOf(site));
    },
    okInApp(handle, app) {
      const r = store.resolve(handle);
      return !!r && r.kind !== "proxy" && !!r.item.okApps?.includes(app);
    },
    allowApp(handle, app, id) {
      const v = structuredClone(load());
      const x = handle.startsWith("me.") ? v.details[handle.slice(3) as DetailKey] : handle.startsWith("signin:") ? v.signins.find((y) => y.handle === handle && y.id === id) : v.cards.find((y) => y.handle === handle);
      if (!x || !app) return false;
      if (!x.okApps?.includes(app)) x.okApps = [...(x.okApps ?? []), app];
      save(v);
      return true;
    },
    record(use) {
      const v = structuredClone(load());
      const at = use.at ?? new Date().toISOString();
      const last = v.uses[v.uses.length - 1];
      // One line per fill run: the same thing filled on the same site by the same task.
      if (last && use.what === "filled" && last.what === "filled" && last.handle === use.handle && last.site === use.site && last.taskId === use.taskId) last.at = at;
      else v.uses.push({ ...use, at });
      if (v.uses.length > USES_KEPT) v.uses = v.uses.slice(-USES_KEPT);
      const mark = (x: { usedAt?: string }) => (x.usedAt = at);
      if (use.what === "filled") {
        for (const x of v.signins) if (x.handle === use.handle) mark(x);
        for (const x of v.cards) if (x.handle === use.handle) mark(x);
        if (use.handle.startsWith("me.")) {
          const d = v.details[use.handle.slice(3) as DetailKey];
          if (d) mark(d);
        }
      }
      save(v);
    },
    scrubList() {
      if (!existsSync(path) && !cache) return [];
      const v = load();
      const out = new Set<string>();
      for (const s of v.signins) out.add(s.password);
      for (const c of v.cards) {
        out.add(c.number);
        out.add(c.number.replace(/(\d{4})(?=\d)/g, "$1 "));
        out.add(c.number.replace(/(\d{4})(?=\d)/g, "$1-"));
        if (c.number.length === 15) out.add(`${c.number.slice(0, 4)} ${c.number.slice(4, 10)} ${c.number.slice(10)}`);
      }
      for (const k of DETAIL_KEYS) if (DETAIL_CLASS[k] === "fill" && v.details[k]) out.add(v.details[k]!.value);
      // D233: keys, kept or given once.
      for (const k of v.keys) out.add(k.value);
      for (const g of v.grants) if (g.value) out.add(g.value);
      // D840: Exit passwords (never logged either, but belt and braces).
      for (const p of v.proxies ?? []) out.add(p.password);
      // D1156: 1Password's token. What is read there is hidden by its fingerprint (onepassword.ts).
      if (v.onepassword) out.add(v.onepassword.token);
      return [...out].filter((x) => x && x.length >= 6).sort((a, b) => b.length - a.length);
    },
    onChange(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
  return store;
}

/** Hide every saved value in a text a model or a client is about to read. */
export function scrub(text: string, list: string[]): string {
  if (!text || !list.length) return text;
  let out = text;
  for (const s of list) if (out.includes(s)) out = out.split(s).join("••••••");
  return out;
}
