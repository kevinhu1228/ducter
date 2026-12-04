// D840 (issue #433): 出口 / Exit — how Ducter's own browser leaves one computer: direct (the
// default), or through a proxy, for every site or only the sites named. The setting is that one
// computer's own, persisted in its <dataDir>/browser-exit.json like abilities.json, so it never
// travels to another computer; the Chrome that runs there reads it at each start. A proxy
// password is never here: it lives in 密码和银行卡 / Passwords & cards (saved.ts, kind "proxy")
// and is handed only to the computer that runs Chrome, at launch, answered over CDP
// Fetch.authRequired (browser/proxy-auth.ts). `DUCTER_CHROME_FLAGS` stays a test hook on the
// machine it is set on; the home's flags never reach a worker's Chrome.

export const EXIT_FILE = "browser-exit.json";

/** The proxy schemes Chrome takes: http, https, or socks5 (socks5 can't carry a password). */
export type ExitScheme = "http" | "https" | "socks5";

/** One computer's proxy, as stored on it. Never a password: the username rides in the address. */
export interface ExitProxy {
  scheme: ExitScheme;
  host: string;
  port: number;
  /** From the address ("http://me@proxy.example.com:8080"); a password is kept apart, never here. */
  username?: string;
  /** all: every site; listed: only `sites`. */
  scope: "all" | "listed";
  /** Domains ("github.com"; subdomains match), for scope "listed". */
  sites: string[];
}

export interface ExitSettings {
  /** direct: what happened before D840 (and still does by default). */
  mode: "direct" | "proxy";
  proxy?: ExitProxy;
}

/** The Exit setting as a client sees it on a computer's card: no password, only whether one is kept. */
export interface ExitView {
  mode: "direct" | "proxy";
  proxy?: {
    scheme: ExitScheme;
    /** The address as saved, without a password: "socks5://me@127.0.0.1:1080". */
    address: string;
    host: string;
    port: number;
    username?: string;
    scope: "all" | "listed";
    sites: string[];
    /** A password for this proxy is saved in Passwords & cards. */
    passwordKept: boolean;
  };
  /** The browser on that computer is running now, so a change applies the next time it opens. */
  running?: boolean;
}

/** What a client sends to set the Exit on one computer. `address` may hold a user name, never a password. */
export interface ExitInput {
  mode: "direct" | "proxy";
  address?: string;
  scope?: "all" | "listed";
  sites?: string[];
}

export type ExitProblem = "bad_address" | "password_in_address" | "socks5_password" | "no_sites" | "too_many_sites" | "worker_offline" | "worker_old" | "not_browse";

/** Why an Exit can't be what was asked, in words the client picks (glossary); never the raw reason. */
export const EXIT_PROBLEMS: ExitProblem[] = ["bad_address", "password_in_address", "socks5_password", "no_sites", "too_many_sites", "worker_offline", "worker_old", "not_browse"];

/** The most sites one Exit lists: a short list, not a routing table. */
export const EXIT_SITES_MAX = 50;

/** Domains as kept: lower case, bare (no scheme, path, port or www.), no doubles. */
export function normalizeSites(list: unknown): string[] {
  const out: string[] = [];
  for (const raw of Array.isArray(list) ? list : []) {
    let s = String(raw ?? "").trim().toLowerCase();
    if (!s) continue;
    if (!/^[a-z][a-z0-9+.-]*:\/\//.test(s)) s = `https://${s}`;
    try {
      s = new URL(s).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) && !out.includes(s)) out.push(s);
  }
  return out.slice(0, EXIT_SITES_MAX);
}

/**
 * One proxy address as typed: "http://proxy.example.com:8080", "socks5://127.0.0.1:1080",
 * "https://me@proxy.example.com:3128". A password in the address is refused (it would sit in a
 * settings file and a Chrome flag): it belongs in Passwords & cards.
 */
export function parseExitAddress(raw: unknown): { ok: true; proxy: { scheme: ExitScheme; host: string; port: number; username?: string } } | { ok: false; problem: ExitProblem } {
  const s = String(raw ?? "").trim();
  if (!s) return { ok: false, problem: "bad_address" };
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : `http://${s}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return { ok: false, problem: "bad_address" };
  }
  const scheme = u.protocol.replace(/:$/, "");
  if (scheme !== "http" && scheme !== "https" && scheme !== "socks5") return { ok: false, problem: "bad_address" };
  // Chrome can't send a socks5 password at all, so say that first: it is why the proxy won't work.
  if (scheme === "socks5" && (u.username || u.password)) return { ok: false, problem: "socks5_password" };
  // A password in the address would be written to a settings file and a Chrome flag: never.
  if (u.password !== "") return { ok: false, problem: "password_in_address" };
  if (!u.hostname || !/^[a-z0-9.:[\]-]+$/i.test(u.hostname)) return { ok: false, problem: "bad_address" };
  const port = u.port ? Number(u.port) : scheme === "https" ? 443 : scheme === "socks5" ? 1080 : 80;
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) return { ok: false, problem: "bad_address" };
  return { ok: true, proxy: { scheme, host: u.hostname, port, ...(u.username ? { username: decodeURIComponent(u.username) } : {}) } };
}

/** The address as shown and stored, never a password: "socks5://me@127.0.0.1:1080". */
export function exitAddress(p: { scheme: ExitScheme; host: string; port: number; username?: string }): string {
  return `${p.scheme}://${p.username ? `${encodeURIComponent(p.username)}@` : ""}${p.host}:${p.port}`;
}

/** The proxy's host:port, what its saved password is kept under in Passwords & cards. */
export const exitProxyKey = (p: { host: string; port: number }): string => `${p.host}:${p.port}`;

/**
 * The whole choice as one setting, or why it can't be. scope "listed" with no sites, or more
 * than EXIT_SITES_MAX, is refused; a socks5 proxy with a user name is refused (Chrome can't send
 * a socks5 password).
 */
export function checkExit(input: ExitInput): { ok: true; exit: ExitSettings } | { ok: false; problem: ExitProblem } {
  if (input.mode !== "proxy") return { ok: true, exit: { mode: "direct" } };
  const a = parseExitAddress(input.address);
  if (!a.ok) return a;
  const sites = normalizeSites(input.sites ?? []);
  const scope = input.scope === "all" ? "all" : "listed";
  if (scope === "listed") {
    if (!sites.length) return { ok: false, problem: "no_sites" };
    if ((input.sites ?? []).length > EXIT_SITES_MAX) return { ok: false, problem: "too_many_sites" };
  }
  return { ok: true, exit: { mode: "proxy", proxy: { ...a.proxy, scope, sites } } };
}

// ---------- what Chrome is told (never a password) ----------

/** The PAC that sends only the listed sites through the proxy (base64 below; never a file:// PAC: Chrome 157 ignores it). */
export function pacText(p: ExitProxy): string {
  const via = p.scheme === "socks5" ? "SOCKS5" : p.scheme === "https" ? "HTTPS" : "PROXY";
  const entry = `${via} ${p.host}:${p.port}`;
  const listed = p.scope === "listed" && p.sites.length ? p.sites : [""];
  const tests = listed
    .flatMap((s) => (s ? [`shExpMatch(host, "${s}")`, `shExpMatch(host, "*.${s}")`] : []))
    .join(" || ");
  return `function FindProxyForURL(url, host) {\n  if (${tests || "false"}) {\n    return "${entry}";\n  }\n  return "DIRECT";\n}`;
}

/** Base64 of a string's UTF-8 bytes, without Buffer (this module is shared with the web client). */
function base64(text: string): string {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes = new TextEncoder().encode(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += abc[a >> 2] + abc[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : abc[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : abc[c & 63];
  }
  return out;
}

/** The PAC as a data: URL Chrome takes on its command line. */
export function pacDataUrl(p: ExitProxy): string {
  return `data:application/x-ns-proxy-autoconfig;base64,${base64(pacText(p))}`;
}

/**
 * The flags for one proxy (D840): `--proxy-server` for every site, or a `data:` PAC for only the
 * listed ones, and always the WebRTC policy, so UDP that skips the proxy can't reveal the
 * computer's own address. No password ever lands here.
 */
export function exitFlags(p: ExitProxy): string[] {
  const route = p.scope === "all" ? [`--proxy-server=${p.scheme}://${p.host}:${p.port}`] : [`--proxy-pac-url=${pacDataUrl(p)}`];
  return [...route, "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"];
}

/** The view of one setting for a computer's card. */
export function exitView(exit: ExitSettings, passwordKept: boolean, running?: boolean): ExitView {
  if (exit.mode !== "proxy" || !exit.proxy) return { mode: "direct", ...(running ? { running } : {}) };
  const p = exit.proxy;
  return {
    mode: "proxy",
    proxy: {
      scheme: p.scheme,
      address: exitAddress(p),
      host: p.host,
      port: p.port,
      ...(p.username ? { username: p.username } : {}),
      scope: p.scope,
      sites: p.scope === "listed" ? p.sites : [],
      passwordKept: passwordKept && !!p.username,
    },
    ...(running ? { running } : {}),
  };
}

/** A setting as the input that makes it: what a worker gets so it can check it again before writing. */
export function exitInputOf(exit: ExitSettings): ExitInput {
  if (exit.mode !== "proxy" || !exit.proxy) return { mode: "direct" };
  return { mode: "proxy", address: exitAddress(exit.proxy), scope: exit.proxy.scope, sites: exit.proxy.sites };
}
