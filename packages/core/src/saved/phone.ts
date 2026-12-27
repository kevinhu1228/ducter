// D1191 (design/autofill.md §3b): fill by reference in an app on a phone, the person's own while it
// is lent or Ducter's. The promises are the browser's (fill.ts); what differs is the place. A page has
// an address; an app has the id Android gives it and the certificate it is signed with, so:
//   - a sign-in or a private detail waits for the owner's OK the first time in each app, by the app's
//     name as Android says it; the card says whether the sign-in's own website names that app as its
//     own (its assetlinks.json, the statement Android itself checks), and says so when it doesn't;
//   - a form on a web page shown inside an app has an address nobody here can read: its card says so,
//     and its OK is for this task only;
//   - a browser on the phone gets nothing: sites are filled in Ducter's own browser, where the address
//     is read by code;
//   - every payment is one Pay card for that app, 15 minutes, the security code from the card;
//   - what was filled is hidden wherever the phone's screen is read again, and no picture is taken
//     while it shows. (Android draws a password as dots, a card number as it is.)
import type { PayAsk, Question, SavedApp } from "@ducter/protocol";
import { DETAIL_CLASS, siteOf, type DetailKey } from "@ducter/protocol/src/saved.ts";
import type { Screen } from "../android/screen.ts";
import { OnePasswordError, WHY_TEXT, type OnePassword } from "./onepassword.ts";
import { CARD_PARTS, type SavedStore } from "./store.ts";

/** The app in front, as the phone says it. */
export interface PhonePlace {
  app: string;
  name: string;
  /** SHA-256 of what it is signed with, hex without colons. */
  certs: string[];
  /** It opens any website: a browser. */
  browser: boolean;
}

/** Browsers by their id, for a phone that can't say (the phone's own word is asked too). */
const BROWSER = /^(com\.android\.(chrome|browser)|com\.chrome\.|org\.chromium\.|org\.mozilla\.|com\.microsoft\.emmx|com\.sec\.android\.app\.sbrowser|com\.opera\.|com\.brave\.|com\.vivaldi\.|com\.duckduckgo\.|com\.UCMobile|com\.uc\.browser|com\.tencent\.mtt|com\.quark\.browser|com\.kiwibrowser|com\.mi\.globalbrowser|mark\.via)/i;
export const isBrowser = (p: Pick<PhonePlace, "app" | "browser">) => p.browser || BROWSER.test(p.app);

/** An app is its id and who signed it: the same id signed by someone else asks again. */
export const appKey = (a: { id: string; cert?: string }) => `${a.id}@${(a.cert ?? "").slice(0, 32)}`;

/**
 * Whether the site itself says this app is its own: the statement Android checks before it opens the
 * site's links in the app. undefined: it couldn't be asked. No redirects, 5 s, 1 MB.
 */
export async function siteNamesApp(site: string, app: string, certs: string[], fetcher: typeof fetch = fetch): Promise<boolean | undefined> {
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(site) || !certs.length) return undefined;
  const want = new Set(certs.map((c) => c.toUpperCase()));
  let heard = false;
  for (const host of site.startsWith("www.") ? [site] : [site, `www.${site}`]) {
    try {
      const r = await fetcher(`https://${host}/.well-known/assetlinks.json`, { redirect: "manual", signal: AbortSignal.timeout(5_000) });
      if (!r.ok) {
        if (r.status === 404) heard = true;
        continue;
      }
      const text = await r.text();
      if (text.length > 1_000_000) continue;
      const list = JSON.parse(text);
      if (!Array.isArray(list)) continue;
      heard = true;
      for (const x of list) {
        const t = x?.target;
        if (t?.namespace !== "android_app" || t.package_name !== app || !Array.isArray(x.relation)) continue;
        if (!x.relation.some((y: unknown) => y === "delegate_permission/common.get_login_creds" || y === "delegate_permission/common.handle_all_urls")) continue;
        if ((t.sha256_cert_fingerprints ?? []).some((f: unknown) => want.has(String(f).replaceAll(":", "").toUpperCase()))) return true;
      }
    } catch {
      // not reachable, or not JSON: unknown
    }
  }
  return heard ? false : undefined;
}

/** What the phone's tools ask of the saved things. */
export interface PhoneSaved {
  /** Something is saved at all (its tools are listed only then). */
  any(): boolean;
  /** The value for one field, or what the task is told instead (a card was raised). Throws in plain words. */
  value(taskId: string, a: { use: string; part?: string; web: boolean; place: PhonePlace; phone?: string }): Promise<{ ask: string } | { value: string; said: string; typing(): void; filled(): void }>;
  askToPay(taskId: string, a: { use: string; amount: string; currency: string; what?: string; web: boolean; place: PhonePlace; phone?: string }): string;
  /** This task's payment Go is open for this app: its own pay button needs no second Go. */
  mayPay(taskId: string, app: string): boolean;
  /** The screen as a model may read it; hid: something filled shows on it. */
  hide(taskId: string, s: Screen): { s: Screen; hid: boolean };
  /** Something was filled in this task since it started (a screen that can't be read isn't pictured then). */
  filledAny(taskId: string): boolean;
  scrub(text: string): string;
}

export interface PhoneApproval {
  handle: string;
  app: SavedApp;
  until: number;
  cvc?: string;
}

export interface PhoneSavedDeps {
  saved: SavedStore;
  now: () => number;
  any: () => boolean;
  title: (taskId: string) => string | undefined;
  ask: (taskId: string, q: Question, summary: string) => void;
  onePassword?: OnePassword;
  scrub?: (text: string) => string;
  fetcher?: typeof fetch;
}

export interface PhoneSavedCore extends PhoneSaved {
  /** The person's answer on one of its cards. */
  answered(taskId: string, go: boolean, a: { pay?: PayAsk; fill?: { handle: string; id?: string; app?: SavedApp } }, cvc?: string): void;
  codes(): string[];
}

const squeeze = (s: string) => s.replace(/[\s/.\-]+/g, "").toLowerCase();

export function createPhoneSaved(d: PhoneSavedDeps): PhoneSavedCore {
  const { saved, now } = d;
  const approvals = new Map<string, PhoneApproval>();
  /** What this task had filled, for hiding it (memory only). */
  const filled = new Map<string, Set<string>>();
  const pending = new Set<string>();
  /** OKs for a web page inside an app: this task's, while Ducter runs. */
  const once = new Set<string>();
  const keyOf = (taskId: string, handle: string, id: string | undefined, app: SavedApp) => `${taskId} ${handle} ${id ?? ""} ${appKey(app)}${app.web ? " web" : ""}`;

  const appOf = (p: PhonePlace, web: boolean, phone?: string): SavedApp => {
    if (isBrowser(p)) throw new Error(`${p.name} is a browser, and its page's address can't be read safely on a phone, so nothing saved is filled there. If the site has an app on this phone, use that; if the work can be done on the website, say in your report that it needs Ducter's own browser; otherwise the user does this step (phone_ask_user).`);
    return { id: p.app, name: p.name || p.app, ...(p.certs[0] ? { cert: p.certs[0].toLowerCase() } : {}), ...(phone ? { phone } : {}), ...(web ? { web: true as const } : {}) };
  };
  // An app names itself: in a model's text its name is data, in quotes.
  const at = (a: SavedApp) => `${JSON.stringify(a.name)}${a.web ? " (a web page inside it)" : ""}`;
  const allowed = (taskId: string, handle: string, id: string | undefined, app: SavedApp) => (app.web ? once.has(keyOf(taskId, handle, id, app)) : saved.okInApp(handle, appKey(app)));
  const wait = (what: string) => `${what} End your turn now; when they answer you'll get a message, then phone_look and call phone_fill again.`;

  const same = (value: string, text: string) => {
    const v = squeeze(value);
    const t = squeeze(text);
    if (!v || !t) return false;
    if (v === t) return true;
    return (v.length >= 4 && t.includes(v)) || (t.length >= 3 && v.includes(t));
  };

  return {
    any: d.any,
    async value(taskId, a) {
      const handle = a.use.trim();
      let r = saved.resolve(handle);
      if (!r && d.onePassword && /^signin:/.test(handle)) await d.onePassword.fresh(), (r = saved.resolve(handle));
      if (!r || r.kind === "proxy") throw new Error(`nothing is saved as "${handle}": call saved_list for the handles`);
      const app = appOf(a.place, a.web, a.phone);
      const part = a.part?.trim() || undefined;
      const task = d.title(taskId);
      let value: string;
      if (r.kind === "signin") {
        const { item, site, label } = r;
        if (!allowed(taskId, handle, item.id, app)) {
          const k = keyOf(taskId, handle, item.id, app);
          if (pending.has(k)) return { ask: wait(`The user is already being asked to OK this saved sign-in in ${at(app)}.`) };
          const known = app.web ? undefined : await siteNamesApp(siteOf(site), app.id, a.place.certs, d.fetcher).catch(() => undefined);
          if (pending.has(k)) return { ask: wait(`The user is already being asked to OK this saved sign-in in ${at(app)}.`) };
          pending.add(k);
          d.ask(
            taskId,
            { id: "fill", text: `First time signing in to the app ${JSON.stringify(app.name)} (${app.id}) with what the user saved for ${site}`, blocking: true, default: "OK", reversible: false, fill: { site: app.name, handle, label, kind: "signin", id: item.id, ...(item.username ? {} : { noUser: true as const }), app: { ...app, of: site, ...(known === undefined ? {} : { known }) } } },
            `Wants to sign in to ${app.name} with your saved sign-in.`,
          );
          return { ask: wait(`This is the first time this saved sign-in is used in ${at(app)}: the user was asked to OK it.`) };
        }
        const piece = part ?? "username";
        if (item.op && (piece !== "username" || !item.username)) {
          if (piece !== "username" && piece !== "password" && piece !== "code") throw new Error(`a sign-in in 1Password fills username, password or code, not ${piece}`);
          try {
            value = await d.onePassword!.read(handle, piece, site);
          } catch (err) {
            const why = err instanceof OnePasswordError ? err.why : "failed";
            throw new Error(`Nothing was filled: ${WHY_TEXT[why]}. Ask the user to sign in themselves on the phone (phone_ask_user, saying why).`);
          }
        } else value = saved.secret(handle, piece);
      } else if (r.kind === "detail") {
        if (DETAIL_CLASS[r.key as DetailKey] === "fill" && !allowed(taskId, handle, undefined, app)) {
          const k = keyOf(taskId, handle, undefined, app);
          const what = r.label.toLowerCase();
          if (pending.has(k)) return { ask: wait(`The user is already being asked to OK giving ${at(app)} their ${what}.`) };
          pending.add(k);
          d.ask(taskId, { id: "fill", text: `First time giving the app ${JSON.stringify(app.name)} (${app.id}) the user's ${what}`, blocking: true, default: "OK", reversible: false, fill: { site: app.name, handle, label: r.label, kind: "detail", app } }, `Wants to give ${app.name} your ${what}.`);
          return { ask: wait(`The user's ${what} goes to ${at(app)} for the first time: the user was asked to OK it.`) };
        }
        value = r.item.value;
      } else {
        const p = part ?? "number";
        const g = approvals.get(taskId);
        if (g && g.until < now()) approvals.delete(taskId);
        if (!g || g.until < now() || g.handle !== handle || appKey(g.app) !== appKey(app)) throw new Error("D191: a card is filled only after the user's Go on a pay card. Call phone_ask_to_pay with this card, the amount and what it buys (on the app's checkout), then end your turn.");
        if (app.web && !g.app.web) throw new Error(`This card form is on a web page inside ${app.name}, and the user's Go didn't say so, so nothing was filled. If this is the checkout's real form, call phone_ask_to_pay again on this screen, then end your turn.`);
        if (!(CARD_PARTS as readonly string[]).includes(p)) throw new Error(`a card fills ${CARD_PARTS.join(", ")}, not ${p}`);
        if (p === "cvc") {
          if (!g.cvc) throw new Error("No security code came with the Go (it is never kept). Leave the field empty and say so in your report.");
          value = g.cvc;
        } else value = saved.secret(handle, p);
      }
      const said = r.kind === "card" ? `${r.label}, ${part ?? "number"}` : r.kind === "signin" ? `${r.site}, ${part ?? "username"}` : r.label;
      const label = r.label;
      // What the task may know already (a user name, a name, an expiry: saved_list says them) isn't hidden.
      const secret = !(r.kind === "detail" && DETAIL_CLASS[r.key as DetailKey] === "read") && !(r.kind === "signin" && (part ?? "username") === "username" && !!r.item.username) && !(r.kind === "card" && /^(name|exp)/.test(part ?? ""));
      return {
        value,
        said,
        // Hidden from before it is typed: a phone that answers late may have typed it all the same.
        typing: () => {
          if (secret) filled.set(taskId, (filled.get(taskId) ?? new Set<string>()).add(value));
        },
        filled: () => {
          saved.record({ handle, label, site: app.name, what: "filled", taskId, ...(task ? { task } : {}) });
        },
      };
    },
    askToPay(taskId, a) {
      const handle = a.use.trim();
      const r = saved.resolve(handle);
      if (!r || r.kind !== "card") throw new Error(`"${handle}" isn't a saved card: call saved_list for the handles`);
      const amount = a.amount.replace(/[^\d.,]/g, "");
      if (!/\d/.test(amount)) throw new Error("amount must be the total the app shows, as a number");
      const currency = a.currency.trim().toUpperCase().slice(0, 3);
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error("currency must be an ISO code like USD");
      const app = appOf(a.place, a.web, a.phone);
      const what = (a.what ?? "").trim().slice(0, 120);
      const pay: PayAsk = { site: app.name, amount, currency, ...(what ? { what } : {}), handle, card: r.label, last4: r.item.number.slice(-4), needsCvc: true, firstHere: !saved.okInApp(handle, appKey(app)), app };
      approvals.delete(taskId);
      d.ask(taskId, { id: "pay", text: `Pay ${currency} ${amount} in the app ${JSON.stringify(app.name)} (${app.id}) with ${r.label}${what ? ` (${what})` : ""}?${app.web ? " The card form is on a web page inside that app." : ""}`, blocking: true, reversible: false, pay }, `Wants to pay ${currency} ${amount} in ${app.name}.`);
      return `Asked the user to Go this payment (${currency} ${amount} in ${at(app)}, ${r.label}). End your turn now. After Go you'll get a message: fill the card with phone_fill, place the order once (that button needs no second Go), and report what the app confirmed.`;
    },
    mayPay(taskId, app) {
      const g = approvals.get(taskId);
      return !!g && g.until >= now() && g.app.id === app;
    },
    hide(taskId, s) {
      const vals = filled.get(taskId);
      if (!vals?.size) return { s, hid: false };
      let hid = false;
      // A field holding it says only that it is filled, however the app spaced it or cut it into boxes.
      const nodes = s.nodes.map((n) => {
        if (!n.editable || n.password || ![...vals].some((v) => same(v, n.label))) return n;
        hid = true;
        return { ...n, label: "(filled from saved; hidden)" };
      });
      // Shown elsewhere (a picture of the card being drawn): a long value anywhere in the words.
      const mask = (t: string) => {
        const q = squeeze(t);
        if (![...vals].some((v) => squeeze(v).length >= 6 && q.includes(squeeze(v)))) return t;
        hid = true;
        return "(hidden: it shows what was filled from saved)";
      };
      return { s: { ...s, nodes: nodes.map((n) => ({ ...n, label: mask(n.label) })), lines: s.lines.map(mask) }, hid };
    },
    filledAny: (taskId) => !!filled.get(taskId)?.size,
    scrub: (t) => d.scrub?.(t) ?? t,
    answered(taskId, go, a, cvc) {
      const task = d.title(taskId);
      if (a.pay?.app) {
        const p = a.pay;
        if (go) {
          approvals.set(taskId, { handle: p.handle, app: p.app!, until: now() + PHONE_PAY_MS, ...(cvc ? { cvc } : {}) });
          saved.allowApp(p.handle, appKey(p.app!));
        }
        saved.record({ handle: p.handle, label: p.card, site: p.app!.name, what: go ? "approved" : "declined", taskId, ...(task ? { task } : {}), amount: `${p.currency} ${p.amount}` });
      } else if (a.fill?.app) {
        const f = a.fill;
        const app = f.app!;
        const k = keyOf(taskId, f.handle, f.handle.startsWith("signin:") ? f.id : undefined, app);
        pending.delete(k);
        const r = saved.resolve(f.handle);
        if (!r) return;
        if (go) {
          // The handle may name another sign-in by now: the OK was for that one.
          if (r.kind === "signin" && r.item.id !== f.id) return;
          if (app.web) once.add(k);
          else if (!saved.allowApp(f.handle, appKey(app), f.id)) return;
        }
        saved.record({ handle: f.handle, label: r.label, site: app.name, what: go ? "ok" : "declined", taskId, ...(task ? { task } : {}) });
      }
    },
    codes: () => [...approvals.values()].filter((a) => a.cvc && a.until >= now()).map((a) => a.cvc!),
  };
}

export const PHONE_PAY_MS = 15 * 60_000;
