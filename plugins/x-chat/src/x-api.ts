// The person's own X: the key they pasted (made once by setup.ts on their computer), the user token
// that key refreshes, and every HTTP call to X. research/315.
//
// The key is one JSON object, given to the server as DUCTER_KEY (Ducter keeps it in
// connection-tokens.json, 0600). X rotates the refresh token on every refresh, so the latest one is
// written to this server's own state folder (its HOME, which Ducter keeps across restarts): a restart
// carries on from it rather than from the pasted one, which is spent after the first refresh.
import { createHash } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface XKey {
  /** The person's own X user id (the account whose DMs these are). */
  user_id: string;
  /** Their developer app's OAuth 2.0 client id, and its secret for a confidential client. */
  client_id: string;
  client_secret?: string;
  /** The user token's refresh token (scopes: tweet.read users.read dm.read dm.write offline.access). */
  refresh_token: string;
  /** The app-only bearer token the activity stream needs. */
  app_bearer: string;
  /**
   * X Chat private keys, as the Chat XDK's exportKeys gave them, base64: the person's own (their
   * account's), or with `client_app_id` the app owner's (X's connected apps: the owner's keys are
   * added to the person's key record, and the person never gives a PIN).
   */
  keys: string;
  /** The `public_key_version` those keys were registered under. */
  key_version: string;
  /** Connected apps: the developer app's numeric id, and the owner account whose keys `keys` are. */
  client_app_id?: string;
  owner_id?: string;
  /** Tests and X's own test hosts only: where the API is (default https://api.x.com). */
  api?: string;
}

const REQUIRED = ["user_id", "client_id", "refresh_token", "app_bearer", "keys", "key_version"] as const;

/** Reads the pasted key; a sentence saying what's missing when it isn't one. */
export function parseKey(raw: string | undefined): XKey {
  if (!raw?.trim()) throw new Error("no key: add X Chat again with the key setup.ts printed");
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(raw);
  } catch {
    throw new Error("the key isn't the JSON setup.ts printed");
  }
  for (const k of REQUIRED) if (typeof j[k] !== "string" || !(j[k] as string).trim()) throw new Error(`the key has no ${k}: run setup.ts again`);
  for (const k of ["client_secret", "client_app_id", "owner_id"]) if (j[k] !== undefined && typeof j[k] !== "string") throw new Error(`the key's ${k} is text`);
  if ((j.client_app_id === undefined) !== (j.owner_id === undefined)) throw new Error("a connected app's key has both client_app_id and owner_id: run setup.ts again");
  let api = "https://api.x.com";
  if (j.api !== undefined) {
    const u = new URL(String(j.api));
    const loop = u.hostname === "127.0.0.1" || u.hostname === "localhost";
    if (!(u.protocol === "https:" || (u.protocol === "http:" && loop))) throw new Error("the key's api is https (http only on this computer)");
    api = u.origin;
  }
  return { ...(j as unknown as XKey), api };
}

interface Tokens {
  seed: string;
  refresh_token: string;
  access_token?: string;
  expires_at?: number;
}

export class XError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly problem?: string,
  ) {
    super(message);
  }
}

export interface XApiOptions {
  key: XKey;
  stateDir: string;
  fetch?: typeof fetch;
  now?: () => number;
}

/** X's API for one person: user-context calls with a refreshed token, and the app's stream. */
export class XApi {
  readonly base: string;
  private readonly key: XKey;
  private readonly file: string;
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;
  private tokens: Tokens;
  private refreshing?: Promise<string>;

  constructor(o: XApiOptions) {
    this.key = o.key;
    this.base = o.key.api ?? "https://api.x.com";
    this.file = join(o.stateDir, "x-tokens.json");
    this.fetcher = o.fetch ?? fetch;
    this.now = o.now ?? Date.now;
    // The pasted key's refresh token names which chain of tokens is current: a key pasted again
    // starts a new chain; the same key carries on from the latest refresh written here.
    const seed = createHash("sha256").update(o.key.refresh_token).digest("hex");
    let saved: Tokens | undefined;
    try {
      if (existsSync(this.file)) saved = JSON.parse(readFileSync(this.file, "utf8")) as Tokens;
    } catch {
      saved = undefined;
    }
    this.tokens = saved?.seed === seed && saved.refresh_token ? saved : { seed, refresh_token: o.key.refresh_token };
  }

  private save(): void {
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.tokens), { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.file);
  }

  /** The user's access token, refreshed a minute before it runs out (or when X refused it). */
  async userToken(force = false): Promise<string> {
    const t = this.tokens;
    if (!force && t.access_token && (t.expires_at ?? 0) - 60_000 > this.now()) return t.access_token;
    this.refreshing ??= (async () => {
      const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: this.tokens.refresh_token, client_id: this.key.client_id });
      const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
      if (this.key.client_secret) headers.authorization = `Basic ${btoa(`${this.key.client_id}:${this.key.client_secret}`)}`;
      const res = await this.fetcher(`${this.base}/2/oauth2/token`, { method: "POST", headers, body });
      const j = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string };
      if (!res.ok || !j.access_token) throw new XError(res.status === 400 ? 401 : res.status, `X refused the sign-in (${j.error_description ?? res.status}): run setup.ts again and add the new key`);
      this.tokens = { seed: this.tokens.seed, refresh_token: j.refresh_token ?? this.tokens.refresh_token, access_token: j.access_token, expires_at: this.now() + (j.expires_in ?? 7200) * 1000 };
      this.save();
      return j.access_token;
    })().finally(() => (this.refreshing = undefined));
    return this.refreshing;
  }

  /** One user-context call; JSON in and out. A 401 refreshes once and tries again. */
  async user<T = unknown>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const once = async (force: boolean) => {
      const tok = await this.userToken(force);
      return this.fetcher(`${this.base}${path}`, {
        method,
        headers: { authorization: `Bearer ${tok}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    };
    let res = await once(false);
    if (res.status === 401) res = await once(true);
    const j = (await res.json().catch(() => ({}))) as { errors?: { title?: string; detail?: string; type?: string }[]; title?: string; detail?: string; type?: string };
    if (!res.ok) {
      const p = j.errors?.[0] ?? j;
      const after = res.headers.get("retry-after");
      throw new XError(res.status, `X answered ${res.status}${p.detail || p.title ? `: ${p.detail ?? p.title}` : ""}${res.status === 429 && after ? ` (try again in ${after} s)` : ""}`, p.type);
    }
    return j as T;
  }

  /** The app's activity stream (app-only bearer): the open response, for the caller to read. */
  stream(o: { backfillMinutes?: number; signal?: AbortSignal } = {}): Promise<Response> {
    const q = o.backfillMinutes ? `?backfill_minutes=${Math.min(5, Math.max(0, Math.round(o.backfillMinutes)))}` : "";
    return this.fetcher(`${this.base}/2/activity/stream${q}`, { headers: { authorization: `Bearer ${this.key.app_bearer}` }, ...(o.signal ? { signal: o.signal } : {}) });
  }
}
