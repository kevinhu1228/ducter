// 密码和银行卡 / Passwords & cards (Autofill in code) (D191, design/autofill.md): sign-ins, cards and the owner's details, kept
// on the home and filled into Ducter's browser by reference. What crosses this file is never a
// secret after it was saved: clients and models see names, handles, the last four digits and the
// details the owner lets Ducter read. A secret goes one way, in one frame (saved_put), and comes
// back only as a dot row.

/** What a saved thing is. */
export type SavedKind = "signin" | "card" | "detail" | "proxy";

/** The owner's details (你的资料 / Your details), one field each. */
export type DetailKey =
  | "name"
  | "email"
  | "phone"
  | "address"
  | "birthday"
  | "passport_number"
  | "passport_country"
  | "passport_expiry"
  | "known_traveler"
  | "loyalty"
  | "seat"
  | "meal";

/**
 * Who may see a detail. read: the partner and its tasks may read it (to choose a seat, to say
 * whose name the booking is in); fill: filled by reference only, and the first time on each site
 * the owner says OK (a passport number, a birthday, a home address).
 */
export const DETAIL_CLASS: Record<DetailKey, "read" | "fill"> = {
  name: "read",
  email: "read",
  phone: "read",
  address: "fill",
  birthday: "fill",
  passport_number: "fill",
  passport_country: "read",
  passport_expiry: "fill",
  known_traveler: "fill",
  loyalty: "fill",
  seat: "read",
  meal: "read",
};

export const DETAIL_KEYS = Object.keys(DETAIL_CLASS) as DetailKey[];

/** What a client sends to save one thing (the only frame that carries a secret). id: edit that one. */
export type SavedInput =
  | { kind: "signin"; id?: string; site: string; username: string; password?: string; label?: string }
  | { kind: "card"; id?: string; label?: string; name: string; number?: string; expMonth: number; expYear: number; postcode?: string }
  | { kind: "detail"; values: Partial<Record<DetailKey, string>> }
  // D233: 密钥 / Keys. env: the variable a command reads (DO_TOKEN); a key saved under an env that
  // is already kept replaces that one's value. value: needed to add one; empty on an edit keeps it.
  | { kind: "key"; id?: string; name: string; env: string; value?: string }
  // D840: 出口的密码 / an Exit's password, as its proxy's address ("http://me@proxy.example.com:8080";
  // never the password in it). The address is what the password is kept under. password: needed to
  // add one; empty on an edit keeps it.
  | { kind: "proxy"; id?: string; address: string; password?: string };

/** D233: the name a key is used by: an environment variable, upper case. */
export const KEY_ENV = /^[A-Z_][A-Z0-9_]{0,63}$/;
/**
 * D233: names a key may not take: they change how a shell or a program loads (PATH, LD_PRELOAD,
 * NODE_OPTIONS…) or are Ducter's own. Sourcing one inside a command could run something else.
 */
export const KEY_ENV_DENIED = /^(?:PATH|HOME|USER|LOGNAME|SHELL|PWD|OLDPWD|IFS|ENV|BASH_ENV|BASH_FUNC_.*|PS[0-4]|PROMPT_COMMAND|TERM|TMPDIR|LANG|LC_.*|LD_.*|DYLD_.*|NODE_OPTIONS|NODE_PATH|PYTHONPATH|PYTHONSTARTUP|PERL5LIB|PERL5OPT|RUBYOPT|RUBYLIB|GIT_DIR|GIT_EXEC_PATH|GIT_SSH|GIT_SSH_COMMAND|SSH_AUTH_SOCK|DUCTER_.*|NMEM_.*)$/;

/** D233: 密钥 / Keys as clients see them: never the value; a known key's head when it has one ("dop_v1_••••••"). */
export interface KeyView {
  id: string;
  kind: "key";
  handle: string; // "key:DO_TOKEN"
  env: string;
  name: string; // what it is: "DigitalOcean deploy token"
  hint?: string; // a recognisable head then ••••••; absent: the client says only that it is kept
  addedAt: string;
  usedAt?: string;
}

/**
 * D233: a task asks the person for a key ({task} 需要一个密钥 / {task} needs a key). Set by Ducter's
 * ask_for_key only. file: where the task's keys are on the home (not a secret: the path it sources).
 */
export interface KeyAsk {
  env: string;
  name: string;
  why?: string; // the task's own words, one line
  file: string;
  saved?: boolean; // a key under this env is already kept (the card then offers to replace it)
}

/** One saved sign-in or card as clients and models see it. */
export interface SavedView {
  id: string;
  handle: string; // what tasks name it by: "signin:github.com", "card:visa-4242"
  kind: "signin" | "card";
  label: string; // "GitHub", "Visa ••4242" (the owner's own label when given)
  site?: string; // a sign-in's site
  username?: string; // a sign-in's user name (not a secret: it says which account)
  brand?: string; // a card's network: visa, mastercard, amex, unionpay, jcb, discover, card
  last4?: string;
  exp?: string; // "08/29"
  name?: string; // the name on the card
  addedAt: string;
  usedAt?: string;
  okSites?: string[]; // sites the owner said OK to (a sign-in's first use)
  /** D1156: 在 1Password 里 / In 1Password: Ducter keeps only where it is; changed and removed there. */
  in?: "onepassword";
  /** Every website a 1Password item names, the first one first: it fills on these and nowhere else (#895). */
  sites?: string[];
}

/** D1156: why 1Password as a whole can't be read now; each client says it in its own words. */
export type OnePasswordProblem = "not_installed" | "unsafe_op" | "old" | "moved_op" | "token" | "unreachable" | "slow" | "limit" | "failed";
/** D1156: why a sign-in card came instead of a fill: the above, or what is wrong with this one sign-in. */
export type OnePasswordWhy = OnePasswordProblem | "moved" | "none" | "no_password" | "no_code";

/** D1156: 从 1Password 用 / Use from 1Password as clients see it: never the token. */
export interface OnePasswordView {
  /** A token is kept. */
  on: boolean;
  /** 1Password's `op` command is on the home. */
  op: boolean;
  /** Where the `op` Ducter runs is; `foundOp`: where another one is now, when that one is gone or no longer safe to run (the person says whether to use it). */
  opPath?: string;
  foundOp?: string;
  /** One is there, but another account on that computer can change it, so it is never run (and none other was found). */
  unsafeOp?: string;
  /** What the last look or connect found, step by step (absent until one ran since Ducter started). */
  check?: OnePasswordCheck;
  /** The one line that installs it there (absent: only the page fits this computer), and 1Password's page about it. */
  install?: string;
  page: string;
  vaults?: string[];
  /** Its sign-ins with a website (the ones tasks can use), and those without one. */
  count?: number;
  noSite?: number;
  lookedAt?: string;
  problem?: OnePasswordProblem;
}

/** D1156: one look at 1Password, as far as it got. `report` is the same for a public issue: never a name, a site, a path or `op`'s words. */
export interface OnePasswordCheck {
  ok: boolean;
  /** Which step it stopped at: finding `op`, running it, reading the vaults, or reading their sign-ins. */
  stopped?: "op" | "version" | "vaults" | "signins";
  version?: string;
  report: string;
}

/**
 * D840: a saved proxy password as clients see it: the proxy's address (never a password) and its
 * user name. Chrome can't send a socks5 password, so only http and https appear here.
 */
export interface ProxyView {
  id: string;
  kind: "proxy";
  handle: string; // "proxy:proxy.example.com:8080"
  address: string; // "http://me@proxy.example.com:8080"
  host: string;
  port: number;
  username: string;
  addedAt: string;
  usedAt?: string;
}

/** 你的资料 / Your details as clients see them: read fields with their value, fill fields only as kept. */
export interface DetailView {
  key: DetailKey;
  handle: string; // "me.passport_number"
  kept: boolean;
  value?: string; // only for read fields
  hint?: string; // a fill field's last characters ("••• 123")
  okSites?: string[];
}

/** 用在了哪儿 / Where it was used: one line per use, no value ever. */
export interface SavedUse {
  at: string;
  handle: string;
  label: string;
  site: string;
  // approved: a payment Go (the amount); ok: a first use on a site. D233 (a key, handle "key:ENV",
  // site ""): given to a task (once: for that task only, not kept), refused (不给 / Don't give).
  what: "filled" | "approved" | "ok" | "declined" | "given" | "refused";
  taskId?: string;
  task?: string; // the task's title then
  amount?: string; // a payment: "USD 128.00"
  once?: boolean; // D233: a key given just this once
}

/** The Autofill list (answer to saved, saved_put, saved_remove). */
export interface SavedFrame {
  t: "saved";
  items: SavedView[];
  details: DetailView[];
  uses: SavedUse[];
  /** D233: 密钥 / Keys (absent from a home before it). */
  keys?: KeyView[];
  /** D840: 出口的密码 / Exit passwords (absent from a home before it). */
  proxies?: ProxyView[];
  /** D1156: 从 1Password 用 / Use from 1Password (absent from a home before it). */
  onepassword?: OnePasswordView;
  /** D233: 让任务向我要密钥 / Let tasks ask me for keys; absent = on. */
  askKeys?: boolean;
  /** Where the secrets are kept, said plainly: keychain (the Mac's), file (a key file on this computer). */
  keptIn: "keychain" | "file";
  ok?: boolean;
  reason?: "invalid" | "not_found" | "failed";
  /** Settings pass 9: which check failed, said by the client in its own words at the field. */
  code?: SavedErrorCode;
  /** The name those words carry (a key's variable name). */
  arg?: string;
  /** The home's own English words, for a log; a client shows its own words for `code`. */
  message?: string;
}

/** Settings pass 9: the checks a saved_put can fail, one word each (the Mac's af.err.<code>). */
export type SavedErrorCode =
  | "site_missing"
  | "user_missing"
  | "password_missing"
  | "password_line"
  | "password_long"
  | "card_number"
  | "card_exp"
  | "card_expired"
  | "card_name"
  | "key_env"
  | "key_env_denied"
  | "key_taken"
  | "key_long"
  | "key_line"
  | "key_missing"
  | "proxy_address"
  | "proxy_user"
  | "proxy_socks5"
  | "proxy_password_in_address"
  // D1156: the token pasted for 1Password: none, not one line that looks like one, or (op_*) what 1Password said to it.
  | "op_token_missing"
  | "op_token_shape"
  | `op_${OnePasswordProblem}`;

/** D191: 付款 / Pay: a Go card for one payment (set by Ducter's browser_ask_to_pay, never by a task's words). */
export interface PayAsk {
  site: string; // the merchant's host, read from the page by code
  frame?: string; // D1186: the card form is another site's, in a frame on that page: its host, read by code
  amount: string; // "128.00"
  currency: string; // "USD"
  what?: string; // "1 night, Hotel Okura, Nov 20" (the task's words)
  handle: string;
  card: string; // "Visa ••4242"
  last4: string;
  needsCvc: boolean; // the card asks for its security code (never kept; it goes to this one fill, never logged)
  firstHere: boolean; // never paid on this site before
  app?: SavedApp; // D1191: paid in this app on a phone, not on a website
}

/**
 * D1191: the app on a phone that gets it, as Android names it (read by code, never the model's word).
 * `site` on the card is then the app's name.
 */
export interface SavedApp {
  id: string; // "com.github.android"
  name: string; // "GitHub"
  cert?: string; // its signing certificate (SHA-256, hex): an app under the same id from someone else is another app
  phone?: string; // "Pixel Fold"; absent: Ducter's own phone
  web?: true; // the form is on a web page shown inside the app, whose address Android doesn't say
  /** A sign-in: the website it is for, and whether that website itself names this app as its own. */
  of?: string;
  known?: boolean;
}

/** D191: 第一次在 {site} 用 / First use on a site: a saved sign-in or a private detail. */
export interface FillAsk {
  site: string; // whose form it is: who gets it
  page?: string; // D1186: that form is in a frame on another site's page: the page's host
  handle: string;
  label: string; // "GitHub (wey@…)", "Passport number"
  kind: "signin" | "detail";
  /** D1156: the sign-in's own id. A handle may name another sign-in later; an OK is for this one only. */
  id?: string;
  /** D1156: its user name isn't in the label: 1Password has none for it, or it can't be shown as it is. */
  noUser?: true;
  /** D1191: filled in this app on a phone. */
  app?: SavedApp;
}

// ---------- Cards: the network, the checksum, how it shows ----------

/** Digits only. */
export const digits = (s: string): string => String(s ?? "").replace(/\D+/g, "");

/** The Luhn check every card number passes. */
export function luhn(num: string): boolean {
  const d = digits(num);
  if (d.length < 12 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** The card network from its first digits. */
export function cardBrand(num: string): string {
  const d = digits(num);
  if (/^4/.test(d)) return "visa";
  if (/^(5[1-5]|2[2-7])/.test(d)) return "mastercard";
  if (/^3[47]/.test(d)) return "amex";
  if (/^62/.test(d)) return "unionpay";
  if (/^35/.test(d)) return "jcb";
  if (/^(6011|65|64[4-9])/.test(d)) return "discover";
  return "card";
}

export const BRAND_NAME: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "Amex", unionpay: "UnionPay", jcb: "JCB", discover: "Discover", card: "Card" };

/** "Visa ••4242". */
export const cardLabel = (brand: string, last4: string): string => `${BRAND_NAME[brand] ?? "Card"} ••${last4}`;

/** This computer's own names. Each port there is a program of its own, so the port is part of the site. */
const LOCAL_HOST = /^(?:(?:.+\.)?localhost|127(?:\.\d{1,3}){3}|\[::1\])$/;

/** A site as saved: the host, lower case, without www. or a path ("https://www.GitHub.com/login" → "github.com"); on this computer, with its port ("localhost:3000"). */
export function siteOf(raw: string): string {
  let s = String(raw ?? "").trim().toLowerCase();
  if (!s) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    const h = u.hostname.replace(/^www\./, "");
    return u.port && LOCAL_HOST.test(h) ? `${h}:${u.port}` : h;
  } catch {
    return "";
  }
}

/** A page on `host` belongs to `site` (the same host, or a subdomain of it: accounts.google.com is google.com's). */
export function onSite(host: string, site: string): boolean {
  const h = siteOf(host);
  const s = siteOf(site);
  return !!h && !!s && (h === s || h.endsWith(`.${s}`));
}

// Names many owners share: under a country (co.uk, com.cn), and hosts that hand a subdomain to anyone.
// Not the whole public suffix list (10,000 lines): the shapes countries use, and the well-known hosts.
const COUNTRY_SUFFIX = /^(?:ac|co|com|edu|gob|gouv|gov|govt|ltd|mil|net|nom|org|plc|sch)\.[a-z]{2}$|^(?:ne|or|go|ad|ed|gr|lg)\.jp$|^(?:or|go|re|pe|ne)\.kr$|^(?:or|go|in|mi)\.th$|^(?:or|go|web|my)\.id$|^(?:me|nhs|police)\.uk$|^(?:or|gv)\.at$|^(?:id|asn)\.au$|^(?:geek|gen|iwi|kiwi|maori|school)\.nz$|^(?:gen|firm|ind|nic|res)\.in$|^(?:idv|game|club)\.(?:tw|hk)$|^(?:or|go|ne)\.(?:ke|tz|ug)$/;
const SHARED_HOSTS = new Set(
  "github.io githubusercontent.com gitlab.io bitbucket.io pages.dev workers.dev r2.dev trycloudflare.com vercel.app now.sh netlify.app herokuapp.com fly.dev onrender.com up.railway.app surge.sh glitch.me repl.co replit.app replit.dev deno.dev web.app firebaseapp.com appspot.com run.app cloudfunctions.net blogspot.com amazonaws.com cloudfront.net awsapprunner.com elasticbeanstalk.com amplifyapp.com azurewebsites.net azurestaticapps.net cloudapp.net blob.core.windows.net web.core.windows.net azureedge.net ngrok.io ngrok.app ngrok-free.app ngrok.dev ts.net loca.lt webflow.io wixsite.com myshopify.com translate.goog hf.space streamlit.app lovable.app csb.app stackblitz.io github.dev app.github.dev duckdns.org nip.io sslip.io".split(" "),
);

/** A name no one site owns, so a sign-in for it would fill on strangers' pages: "co.uk", "github.io", a bare "com". */
export function sharedSuffix(site: string): boolean {
  const s = siteOf(site).replace(/^\.+|\.+$/g, "");
  if (LOCAL_HOST.test(s.replace(/:\d+$/, "")) || s.startsWith("[") || /^[\d.]+$/.test(s)) return false;
  return !s.includes(".") || COUNTRY_SUFFIX.test(s) || SHARED_HOSTS.has(s);
}
