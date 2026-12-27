// Fill by reference (D191, design/autofill.md §3): a task names a saved thing by its handle
// ("card:visa-4242", "signin:github.com", "me.passport_number") and a field by its [number]; code
// on the home types the value into the page. The model never sees the value: it isn't in the
// tool's answer, the field is drawn as dots (so a screenshot shows none), later reads say
// "filled from saved", and every browser tool's answer is scrubbed of saved values besides.
//
// What the code holds, whatever the model does:
//   - a sign-in fills only on its own site (a look-alike page gets nothing), and its first use
//     there waits for the owner's OK; a private detail likewise per site;
//   - a card fills only after the owner's Go on a 付款 / Pay card that names the merchant (the
//     page's host, read by code), the amount and the card's last four, on that site, within
//     15 minutes; the security code comes with that Go and is never kept;
//   - only https pages (or this machine's own, for tests);
//   - a field in another site's frame is that site's: a sign-in goes there only if it is the
//     sign-in's own site too; a private detail's card names both sites, and the OK is for that form on
//     that page; a card goes there only if the Pay card named that very site (D1186);
//   - every use is a line in 用在了哪儿 / Where it was used.
//
// The seam: `FillSeam` is the browser side (where the task's tab is, type one value into one
// field). `hostSeam` drives Ducter's browser over CDP; the live view's own "fill from saved"
// (being built beside this) plugs in as another FillSeam.
import type { Bodies, FillAsk, OnePasswordWhy, PayAsk, Question } from "@ducter/protocol";
import { DETAIL_CLASS, onSite, siteOf, type DetailKey } from "@ducter/protocol/src/saved.ts";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { CoreMcpHub, Ctx } from "../mcp.ts";
import type { BrowserHost } from "../browser/host.ts";
import { BLIND } from "../browser/tools.ts";
import { FOCUS_FUNCTION } from "../browser/reader.ts";
import { frameSessions, openPage, type Page } from "../browser/page.ts";
import { createPhoneSaved, type PhoneSaved } from "./phone.ts";
import { CARD_PARTS, detailLabel, SavedError, type SavedStore } from "./store.ts";
import { OnePasswordError, plainName, WHY_TEXT, type OnePassword } from "./onepassword.ts";

export const PAY_WINDOW_MS = 15 * 60_000;

export interface FillSeam {
  /** The page the task's tab is on now; with a field's [number], also the frame of another site it is in. */
  where(taskId: string, ref?: number): Promise<{ url: string; host: string; frame?: { url: string; host: string } }>;
  /** Whose card forms the page shows now, read afresh: its own, and those of other sites in frames on it. */
  cardForms(taskId: string): Promise<{ url: string; host: string }[]>;
  /** Type `value` into field [ref] of that page and hide it from reads and pictures. */
  fill(taskId: string, ref: number, value: string): Promise<void>;
}

/** Marks a filled field (`this`): drawn as dots, its value hidden from reads (reader.ts reads the mark; page.ts keeps its node too). */
export const MARK_FUNCTION = `function () {
  this.setAttribute("data-ducter-filled", "1");
  this.style.setProperty("-webkit-text-security", "disc", "important");
  this.dispatchEvent(new Event("input", { bubbles: true }));
  this.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}`;

const VALUE_FUNCTION = `function () { return this.value; }`;
const FIELD_FUNCTION = `function () { const t = this.tagName.toLowerCase(); return t === "select" ? "select" : t === "input" || t === "textarea" ? "field" : "none"; }`;
const PICK_FUNCTION = `function (v) { const want = v.toLowerCase(); const o = [...this.options].find((o) => o.value.toLowerCase() === want || o.text.trim().toLowerCase() === want || Number(o.value) === Number(want) && !isNaN(Number(want))); if (!o) return false; this.value = o.value; this.dispatchEvent(new Event("change", { bubbles: true })); return true; }`;

/** The default seam: Ducter's own browser, the task's current tab. */
export function hostSeam(host: BrowserHost): FillSeam {
  const page = async (taskId: string) => {
    const t = host.task(taskId);
    if (!t) throw new Error("this task has no browser of Ducter's");
    if (host.blind(t.profile)) throw new Error(BLIND);
    const { b, sessionId, targetId } = await host.tab(taskId);
    const send = (m: string, p: object = {}, frame?: string) => (host.blind(t.profile) ? Promise.reject(new Error(BLIND)) : b.cdp.send(m, p, frame ?? sessionId));
    return openPage(send, t, targetId, frameSessions(b, targetId));
  };
  // [ref] is the node that was read (page.ts): a re-render that reused it for another field is
  // stale, so a saved value is never typed there.
  const field = (p: Page, ref: number) =>
    p.el(ref).catch((e: Error) => {
      throw /stale/.test(e.message) ? new Error(`the page changed under field [${ref}] since your last read: nothing was filled. browser_read again and use the new number`) : e;
    });
  return {
    async where(taskId, ref) {
      const p = await page(taskId);
      const url = String((await p.eval("location.href").catch(() => "")) ?? "");
      const at = { url, host: siteOf(url) };
      const { doc } = ref === undefined ? { doc: p.top } : await field(p, ref);
      if (!doc.via) return at;
      // A frame without an address of its own (a sandboxed or written one) is nobody's site.
      const inside = String((await doc.eval("location.href").catch(() => "")) ?? "");
      return { ...at, frame: { url: inside, host: siteOf(inside) } };
    },
    async cardForms(taskId) {
      const p = await page(taskId);
      await p.read();
      const out: { url: string; host: string }[] = [];
      for (const url of await p.cardUrls()) out.push({ url, host: siteOf(url) });
      return out;
    },
    async fill(taskId, ref, value) {
      const p = await page(taskId);
      const { objectId, node, doc } = await field(p, ref);
      const kind = await doc.call(objectId, FIELD_FUNCTION);
      if (kind === "none") throw new Error(`[${ref}] isn't a field: browser_read again`);
      if (kind === "select") {
        // A select (expiry month, country): pick the option whose value or text matches.
        if (!(await doc.call(objectId, PICK_FUNCTION, [value]))) throw new Error(`field [${ref}] has no choice that matches the saved value`);
      } else {
        await doc.call(objectId, FOCUS_FUNCTION, [true]);
        await doc.send("Input.insertText", { text: value });
        // A code over several boxes, one figure each: the page may have spread it, or kept only the first.
        if (/^\d{4,10}$/.test(value)) {
          const boxes = await doc.boxes(objectId, value.length);
          for (const b of boxes) doc.markFilled(b.node);
          const held: string[] = [];
          for (const b of boxes) held.push(String((await doc.call(b.objectId, VALUE_FUNCTION).catch(() => "")) ?? ""));
          if (boxes.length && held[0] === value[0] && held.slice(1).every((v) => !v))
            for (const [i, b] of boxes.entries()) {
              if (!i) continue;
              await doc.call(b.objectId, FOCUS_FUNCTION, [true]);
              await doc.send("Input.insertText", { text: value[i]! });
            }
          for (const b of boxes) await doc.call(b.objectId, MARK_FUNCTION).catch(() => {}); // the last figure may have sent the page on
          if (boxes.length) return;
        }
      }
      await doc.call(objectId, MARK_FUNCTION);
      doc.markFilled(node);
    },
  };
}

interface Approval {
  decisionId: string;
  handle: string;
  site: string;
  frame?: string; // D1186: the other site whose form on that page the person said Go to
  amount: string;
  currency: string;
  until: number;
  cvc?: string;
}

/** The few things a fill asks of the decisions (core's own; a test without them reads the Log). */
export interface FillDecisions {
  get(id: string): Bodies["decision"] | undefined;
  pendingOf(taskId: string): string[];
  close(id: string): boolean;
}

export interface FillDeps {
  mcp: CoreMcpHub;
  saved: SavedStore;
  log: LogStore;
  seam: FillSeam;
  tasks: { get(id: string): { persona?: string; residency?: string; title?: string; attention?: string } | undefined; setState(id: string, a: any, r: any, reason?: string): void };
  /** A task uses Ducter's browser (the fill tools are listed only for those). */
  hasBrowser: (taskId: string) => boolean;
  /** D1156: sign-ins kept as pointers are read there, at the moment of the fill. */
  onePassword?: OnePassword;
  decisions?: FillDecisions;
  now?: () => number;
  /** D1191: hides saved values in what a phone's tools answer; and how a site is asked which app is its own. */
  scrub?: (text: string) => string;
  fetcher?: typeof fetch;
}

export interface Fill {
  /** ws: a pay card's security code, held until that decision is answered (never logged). */
  holdCvc(decisionId: string, cvc: string): void;
  /** Whether a decision is a pay card that still needs its code. */
  needsCvc(decisionId: string): boolean;
  approvals(): ReadonlyMap<string, Omit<Approval, "cvc">>;
  /** D436: this task's payment Go is open on this site (the only time a press may pay); D1186: and for the frame the button is in, if another site's. */
  mayPay(taskId: string, site: string, frame?: string): boolean;
  /** The security codes held for payments still open: scrubbed as whole numbers while they are. */
  codes(): string[];
  /** D1156: why this site's sign-in is the person's to do, when it should have come from 1Password. */
  signInWhy(taskId: string, site: string): Promise<OnePasswordWhy | undefined>;
  /** D1191: the same things for an app on a phone. */
  phone: PhoneSaved;
  stop(): void;
}

const isLocal = (url: string) => {
  try {
    const u = new URL(url);
    return u.hostname === "127.0.0.1" || u.hostname === "localhost";
  } catch {
    return false;
  }
};
const secure = (url: string) => url.startsWith("https://") || isLocal(url);

const CARD_ONLY = "D191: a card is filled only after the user's Go on a pay card";

export function registerFillTools(d: FillDeps): Fill {
  const { mcp, saved, log } = d;
  const now = d.now ?? (() => Date.now());
  const approvals = new Map<string, Approval>(); // taskId -> its one payment Go
  const asked = new Map<string, { taskId: string; pay?: PayAsk; fill?: FillAsk }>(); // decisionId -> what it asks
  const cvcs = new Map<string, string>(); // decisionId -> the code typed on its card
  // First-use OKs still open, by task, the thing's own id and site: a second fill (the password after the user
  // name, in the same turn) waits on the same card instead of raising another.
  const pendingOk = new Set<string>();
  // D1156: what was wrong with this very item just now, by task and site: a sign-in card the task asks
  // for next says it too. What is wrong with 1Password as a whole is read fresh (whyNot).
  const failed = new Map<string, { why: OnePasswordWhy; at: number }>();
  // D1186: the card field the task last tried, by its [number]: whose form it is, when the page alone doesn't say.
  const meant = new Map<string, { site: string; ref: number }>();
  const failKey = (taskId: string, site: string) => `${taskId} ${siteOf(site)}`;
  // By the sign-in's own id, never its handle: a handle is given to another once its own is gone.
  const okKey = (taskId: string, id: string, site: string, page?: string) => `${taskId} ${id} ${site} ${page ?? ""}`;
  /** The task's open sign-in cards for this site (never a step of the person's own). */
  const openSignIns = (taskId: string, host: string) =>
    (d.decisions?.pendingOf(taskId) ?? []).flatMap((id) => {
      const c = d.decisions!.get(id);
      return c?.signIn && !c.signIn.step && (onSite(host, c.signIn.site) || onSite(c.signIn.site, host)) ? [c] : [];
    });

  const any = () => {
    try {
      const v = saved.view();
      return v.items.length > 0 || v.details.some((x) => x.kept);
    } catch {
      return false;
    }
  };
  const visible = (ctx: Ctx) => !!ctx.taskId && d.hasBrowser(ctx.taskId) && any();
  const title = (taskId: string) => d.tasks.get(taskId)?.title;

  const ask = (taskId: string, q: Question, summary: string) => {
    const card = d.tasks.get(taskId);
    const body: Bodies["report"] = { taskId, state: "needs_input", summary, questions: [q], evidence: [] };
    log.append({ persona: card?.persona, stream: `task:${taskId}`, origin: "task", kind: "report", body });
    d.tasks.setState(taskId, "needs_you", (card?.residency as any) ?? "hot");
  };

  const phone = createPhoneSaved({ saved, now, any, title, ask, ...(d.onePassword ? { onePassword: d.onePassword } : {}), ...(d.scrub ? { scrub: d.scrub } : {}), ...(d.fetcher ? { fetcher: d.fetcher } : {}) });

  // The decisions the fill asked for, and their answers.
  const unsubscribe = log.subscribe((e) => {
    if (e.kind === "decision") {
      const b = e.body as Bodies["decision"];
      if (b.taskId && (b.pay || b.fill)) asked.set(b.decisionId, { taskId: b.taskId, ...(b.pay ? { pay: b.pay } : {}), ...(b.fill ? { fill: b.fill } : {}) });
      return;
    }
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    let a = asked.get(r.decisionId);
    if (!a) {
      const b = d.decisions?.get(r.decisionId);
      // The person asked for another try at 1Password: what it said a moment ago isn't the answer.
      if (b?.signIn && r.by === "user") d.onePassword?.retry();
      // Answered after a restart: the card's facts are on it (an OK was forgotten and asked again).
      // Never a payment: its Go is for the run that asked, with the code typed on it.
      if (!b?.taskId || !b.fill) return;
      a = { taskId: b.taskId, fill: b.fill };
    }
    asked.delete(r.decisionId);
    const cvc = cvcs.get(r.decisionId);
    cvcs.delete(r.decisionId);
    // D1191: a card about an app on a phone: its answer is for that app, never a site's.
    if (a.pay?.app || a.fill?.app) {
      try {
        phone.answered(a.taskId, r.option === "go", a, cvc);
      } catch (err) {
        console.error("[saved] recording an answer failed:", (err as Error).message);
      }
      return;
    }
    const task = title(a.taskId);
    if (a.fill) pendingOk.delete(okKey(a.taskId, a.fill.id ?? a.fill.handle, a.fill.site, a.fill.page));
    try {
      if (a.pay) {
        if (r.option === "go") {
          approvals.set(a.taskId, { decisionId: r.decisionId, handle: a.pay.handle, site: a.pay.site, ...(a.pay.frame ? { frame: a.pay.frame } : {}), amount: a.pay.amount, currency: a.pay.currency, until: now() + PAY_WINDOW_MS, ...(cvc ? { cvc } : {}) });
          saved.allow(a.pay.handle, a.pay.site);
          saved.record({ handle: a.pay.handle, label: a.pay.card, site: a.pay.site, what: "approved", taskId: a.taskId, ...(task ? { task } : {}), amount: `${a.pay.currency} ${a.pay.amount}` });
        } else saved.record({ handle: a.pay.handle, label: a.pay.card, site: a.pay.site, what: "declined", taskId: a.taskId, ...(task ? { task } : {}), amount: `${a.pay.currency} ${a.pay.amount}` });
      } else if (a.fill) {
        if (r.option === "go") {
          // Not this one any more, or no longer for that site (or a card from before ids): the next fill asks again.
          if (!saved.allow(a.fill.handle, a.fill.site, a.fill.id, a.fill.page)) return;
          saved.record({ handle: a.fill.handle, label: a.fill.label, site: a.fill.site, what: "ok", taskId: a.taskId, ...(task ? { task } : {}) });
        } else saved.record({ handle: a.fill.handle, label: a.fill.label, site: a.fill.site, what: "declined", taskId: a.taskId, ...(task ? { task } : {}) });
      }
    } catch (err) {
      console.error("[saved] recording an answer failed:", (err as Error).message);
    }
  });

  /** D1156: 1Password couldn't give it: the person's sign-in card (the live view as ever), saying why. */
  const askSignIn = (taskId: string, at: { url: string; host: string }, why: OnePasswordWhy): string => {
    if (why === "moved" || why === "no_password" || why === "no_code") failed.set(failKey(taskId, at.host), { why, at: now() });
    const told = `Nothing was filled: ${WHY_TEXT[why]}.`;
    // One card per task and site: the same one stands, one that says something else gives way.
    const open = openSignIns(taskId, at.host);
    if (open.some((c) => c.signIn!.onePassword === why)) return `${told} The user already has a card that says so and lets them sign in to ${at.host} themselves. End your turn; a message arrives when they answer it.`;
    for (const c of open) d.decisions!.close(c.decisionId);
    ask(taskId, { id: "sign_in", text: `Sign in to ${at.host} in Ducter's browser (${WHY_TEXT[why]})`, blocking: true, default: "Signed in", reversible: false, signIn: { site: at.host, url: at.url, onePassword: why } }, `Needs you to sign in to ${at.host}: ${WHY_TEXT[why]}.`);
    return `${told} The user has a card now that says so and lets them sign in to ${at.host} themselves. End your turn; a message arrives when they're signed in (then browser_read to check), or when they want you to try browser_fill again.`;
  };

  mcp.registerWhen(
    "task",
    "browser_fill",
    'Fill one field of the page from what the user saved, by its handle (from saved_list): you never see the value. `use` is the handle; `part` says which piece: a sign-in\'s "username" or "password"; a card\'s "number", "exp" (MM/YY), "exp_month", "exp_year", "cvc", "name" or "postcode". A sign-in fills only on its own site; a card only after browser_ask_to_pay was answered Go.',
    {
      type: "object",
      properties: {
        ref: { type: "number", description: "The field's [number] from the last browser_read." },
        use: { type: "string", description: 'The handle, e.g. "card:visa-4242", "signin:github.com", "me.passport_number".' },
        part: { type: "string", description: "Which piece of a sign-in or card (see above); not for details." },
      },
      required: ["ref", "use"],
    },
    async (args, ctx) => {
      const taskId = ctx.taskId!;
      const handle = String(args.use ?? "").trim();
      const ref = Number(args.ref);
      if (!Number.isInteger(ref) || ref < 1) throw new Error("ref must be a field's number from the last browser_read");
      let r = saved.resolve(handle);
      // D1156: put into the vault since it was last read (or back into it).
      if (!r && d.onePassword && /^signin:/.test(handle)) await d.onePassword.fresh(), (r = saved.resolve(handle));
      if (!r) throw new Error(`nothing is saved as "${handle}": call saved_list for the handles`);
      const at = await d.seam.where(taskId);
      if (!secure(at.url)) throw new Error(`${at.host || "this page"} isn't a secure (https) page: nothing saved is filled here. Tell the user in your report.`);
      /** The frame of another site the field is in, if it is in one: what is typed goes to that site (D1186). */
      const frameOf = async () => {
        const { frame } = await d.seam.where(taskId, ref);
        if (frame && !secure(frame.url)) throw new Error(`[${ref}] is in a frame${frame.host ? ` from ${frame.host}` : ""} on this page that isn't a secure (https) page of its own: nothing saved is filled there. Tell the user in your report.`);
        return frame?.host === at.host ? undefined : frame;
      };
      let frame: { host: string } | undefined;
      let goesTo = at.host;
      const task = title(taskId);
      const part = typeof args.part === "string" && args.part.trim() ? args.part.trim() : undefined;
      let value: string;
      let fromThere: string | undefined; // what 1Password just gave
      if (r.kind === "signin") {
        // D1156: an item in 1Password may name several websites; it fills only on those.
        const site = r.item.op?.sites.find((s) => onSite(at.host, s)) ?? r.site;
        if (!onSite(at.host, site))
          throw new Error(`This sign-in is for ${r.site}, and this page is ${at.host}. Saved sign-ins fill only on their own site, so nothing was filled. If the page is the real sign-in for ${r.site}, browser_open ${r.site} instead; otherwise this may be a look-alike: say so in your report.`);
        // The page being its own site isn't enough: the field may be another site's, in a frame on it.
        const notIts = (f: { host: string } | undefined) => !!f && !onSite(f.host, site);
        const another = (f: { host: string }) => new Error(`[${ref}] is in a frame from ${f.host} on this page, and this sign-in is for ${r!.kind === "signin" ? r!.site : site}. Saved sign-ins fill only on their own site, so nothing was filled. Say so in your report.`);
        frame = await frameOf();
        if (notIts(frame)) throw another(frame!);
        if (!saved.okOn(handle, at.host) && !saved.okOn(handle, site)) {
          if (pendingOk.has(okKey(taskId, r.item.id, site))) return `The user is already being asked to OK this saved sign-in on ${site}. End your turn now; when they answer you'll get a message, then call browser_fill again.`;
          pendingOk.add(okKey(taskId, r.item.id, site));
          ask(taskId, { id: "fill", text: `First time signing in to ${site} with what the user saved${r.item.username ? ` (${quoted(r.item.username)})` : " (its user name isn't shown: 1Password has none for it, or it has characters that can't be shown)"}`, blocking: true, default: "OK", reversible: false, fill: { site: site, handle, label: r.label, kind: "signin", id: r.item.id, ...(r.item.username ? {} : { noUser: true }) } }, `Wants to sign in to ${site} with your saved sign-in.`);
          return `This is the first time this saved sign-in is used on ${site}: the user was asked to OK it. End your turn now; when they answer you'll get a message, then call browser_fill again.`;
        }
        const piece = part ?? "username";
        if (r.item.op && (piece !== "username" || !r.item.username)) {
          if (piece !== "username" && piece !== "password" && piece !== "code") throw new Error(`a sign-in in 1Password fills username, password or code, not ${piece}`);
          try {
            value = await d.onePassword!.read(handle, piece, at.host);
          } catch (err) {
            if (err instanceof OnePasswordError) return askSignIn(taskId, at, err.why);
            throw new Error(`Nothing was filled: ${WHY_TEXT.failed}.`);
          }
          // 1Password took its time: the page the value was read for must still be the one in front.
          const then = await d.seam.where(taskId);
          if (!secure(then.url) || !onSite(then.host, site)) throw new Error(`The page changed to ${then.host || "another one"} while the sign-in was being read, so nothing was filled. browser_read, and go back to ${site} to sign in.`);
          const nowIn = await frameOf();
          if (notIts(nowIn)) throw another(nowIn!);
          failed.delete(failKey(taskId, at.host));
          fromThere = piece;
        } else value = saved.secret(handle, piece);
      } else if (r.kind === "detail") {
        frame = await frameOf();
        goesTo = frame?.host ?? at.host; // whose form it is: that site is the one the user OKs
        const page = frame && at.host; // the OK is for that form on this page
        if (DETAIL_CLASS[r.key as DetailKey] === "fill" && !saved.okOn(handle, goesTo, page)) {
          if (pendingOk.has(okKey(taskId, handle, goesTo, page))) return `The user is already being asked to OK giving ${goesTo} their ${r.label.toLowerCase()}. End your turn now; when they answer you'll get a message, then call browser_fill again.`;
          pendingOk.add(okKey(taskId, handle, goesTo, page));
          ask(taskId, { id: "fill", text: `First time giving ${goesTo} the user's ${r.label.toLowerCase()}${page ? `, in its form on ${page}` : ""}`, blocking: true, default: "OK", reversible: false, fill: { site: goesTo, ...(page ? { page } : {}), handle, label: r.label, kind: "detail" } }, `Wants to give ${goesTo} your ${r.label.toLowerCase()}.`);
          return `The user's ${r.label.toLowerCase()} goes to ${goesTo} for the first time: the user was asked to OK it. End your turn now; when they answer you'll get a message, then call browser_fill again.`;
        }
        value = r.item.value;
      } else {
        const p = part ?? "number";
        frame = await frameOf();
        if (frame || p === "number") meant.set(taskId, { site: at.host, ref });
        const a = approvals.get(taskId);
        if (!a || a.handle !== handle || !onSite(at.host, a.site) || a.until < now()) {
          if (a && a.until < now()) approvals.delete(taskId);
          throw new Error(`${CARD_ONLY}. Call browser_ask_to_pay with this card, the amount and what it buys (on the checkout page), then end your turn.`);
        }
        // D1186: a shop's card form is often its payment company's, in a frame. The Go was for the sites the
        // Pay card named: the page's own, and that one. A frame that came later, or went elsewhere, isn't it.
        if (frame && frame.host !== a.frame)
          throw new Error(`[${ref}] is in a form from ${frame.host} on this page, and the user's Go ${a.frame ? `was for the one from ${a.frame}` : `didn't name another site's form`}, so nothing was filled. If this is the checkout's real card form, call browser_ask_to_pay again (the new card names ${frame.host}), then end your turn; if not, say so in your report.`);
        if (!(CARD_PARTS as readonly string[]).includes(p)) throw new Error(`a card fills ${CARD_PARTS.join(", ")}, not ${p}`);
        if (p === "cvc") {
          if (!a.cvc) throw new Error("No security code came with the Go (it is never kept). Leave the field empty and say so in your report.");
          value = a.cvc;
        } else value = saved.secret(handle, p);
      }
      try {
        await d.seam.fill(taskId, ref, value);
      } catch (err) {
        if (err instanceof SavedError) throw err;
        throw new Error((err as Error).message.split(value).join("••••••"));
      }
      // The fill the person was asked to stand in for has worked: that card is over (one about the code waits for the code).
      let closed = false;
      if (fromThere && fromThere !== "username") for (const c of openSignIns(taskId, at.host)) if (fromThere === "code" || c.signIn!.onePassword !== "no_code") closed = d.decisions!.close(c.decisionId) || closed;
      // Nothing waits for the person any more: the task that asked is the one at work.
      const card = d.tasks.get(taskId);
      if (closed && card?.attention === "needs_you" && !d.decisions!.pendingOf(taskId).length) d.tasks.setState(taskId, "working", card.residency ?? "hot");
      saved.record({ handle, label: r.label, site: goesTo, what: "filled", taskId, ...(task ? { task } : {}) });
      const code = r.kind === "signin" && r.item.op && part === "password" ? ' If the page asks for a one-time code next, call browser_fill on that field with the same handle and part "code".' : "";
      return `Filled [${ref}] from saved (${r.kind === "card" ? `${r.label}, ${part ?? "number"}` : r.kind === "signin" ? `${r.site}, ${part ?? "username"}` : r.label})${frame ? `, in the frame from ${frame.host}` : ""}. The value is hidden from you; browser_read shows the field as filled.${code}`;
    },
    visible,
  );

  /**
   * D1186: the other site whose form will take the card, if it isn't the page's own: the field the task tried
   * last, else the only card form on the page. Read by code from the frame; two of them, and the task says which.
   */
  const cardForm = async (taskId: string, site: string): Promise<string | undefined> => {
    const m = meant.get(taskId);
    const tried = m?.site === site ? await d.seam.where(taskId, m.ref).catch(() => undefined) : undefined;
    const forms = tried ? [tried.frame ?? tried] : await d.seam.cardForms(taskId);
    const hosts = [...new Set(forms.map((f) => f.host))];
    if (hosts.length > 1) throw new Error(`This page has card forms from ${hosts.map((h) => h || "a frame with no address").join(" and ")}, and the user is told which one gets the card. Call browser_fill with this card on the number field you mean (it fills nothing before the Go), then browser_ask_to_pay again.`);
    const f = forms[0];
    if (!f || f.host === site) return undefined;
    if (!secure(f.url)) throw new Error(`The card form on this page is in a frame${f.host ? ` from ${f.host}` : ""} that isn't a secure (https) page of its own: never pay here. Tell the user in your report.`);
    return f.host;
  };

  mcp.registerWhen(
    "task",
    "browser_ask_to_pay",
    "On the checkout page, before any card field: ask the user's Go for this one payment. The card names the merchant (this page's site), the amount and the card's last four. Then end your turn; after Go, fill the card with browser_fill within 15 minutes and place the order once. Never pay without it.",
    {
      type: "object",
      properties: {
        use: { type: "string", description: 'The card\'s handle from saved_list, e.g. "card:visa-4242".' },
        amount: { type: "string", description: 'The total the page shows, e.g. "128.00".' },
        currency: { type: "string", description: 'ISO code, e.g. "USD", "CNY", "JPY".' },
        what: { type: "string", description: 'What it buys, in a few words: "1 night, Hotel Okura, Nov 20".' },
      },
      required: ["use", "amount", "currency"],
    },
    async (args, ctx) => {
      const taskId = ctx.taskId!;
      const handle = String(args.use ?? "").trim();
      const r = saved.resolve(handle);
      if (!r || r.kind !== "card") throw new Error(`"${handle}" isn't a saved card: call saved_list for the handles`);
      const amount = String(args.amount ?? "").replace(/[^\d.,]/g, "");
      if (!/\d/.test(amount)) throw new Error("amount must be the total the page shows, as a number");
      const currency = String(args.currency ?? "").trim().toUpperCase().slice(0, 3);
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error("currency must be an ISO code like USD");
      const at = await d.seam.where(taskId);
      if (!secure(at.url)) throw new Error(`${at.host || "this page"} isn't a secure (https) page: never pay here. Tell the user in your report.`);
      const frame = await cardForm(taskId, at.host);
      const last4 = r.item.number.slice(-4);
      const what = String(args.what ?? "").trim().slice(0, 120);
      const pay: PayAsk = { site: at.host, ...(frame ? { frame } : {}), amount, currency, ...(what ? { what } : {}), handle, card: r.label, last4, needsCvc: true, firstHere: !saved.paidOn(handle, at.host) };
      approvals.delete(taskId);
      ask(taskId, { id: "pay", text: `Pay ${currency} ${amount} at ${at.host} with ${r.label}${what ? ` (${what})` : ""}?${frame ? ` The card goes into a form from ${frame} on that page.` : ""}`, blocking: true, reversible: false, pay }, `Wants to pay ${currency} ${amount} at ${at.host}.`);
      return `Asked the user to Go this payment (${currency} ${amount} at ${at.host}, ${r.label}). End your turn now. After Go you'll get a message: fill the card with browser_fill, place the order once, and report what the site confirmed.`;
    },
    visible,
  );

  return {
    holdCvc(decisionId, cvc) {
      const c = String(cvc ?? "").replace(/\D+/g, "");
      if (!/^\d{3,4}$/.test(c)) throw new Error("the security code is 3 or 4 digits");
      if (!asked.get(decisionId)?.pay) throw new Error("that isn't a payment card");
      cvcs.set(decisionId, c);
    },
    needsCvc: (id) => !!asked.get(id)?.pay?.needsCvc,
    approvals: () => new Map([...approvals].map(([k, { cvc: _c, ...v }]) => [k, v])),
    mayPay: (taskId, site, frame) => {
      const a = approvals.get(taskId);
      return !!a && a.until >= now() && onSite(site, a.site) && (!frame || frame === site || frame === a.frame);
    },

    codes: () => [...[...approvals.values()].filter((a) => a.cvc && a.until >= now()).map((a) => a.cvc!), ...phone.codes(), ...cvcs.values()],
    phone,
    async signInWhy(taskId, site) {
      const was = failed.get(failKey(taskId, site));
      const sticks = was && now() - was.at < 10 * 60_000 ? was.why : undefined;
      if (sticks && sticks !== "moved") return sticks;
      // Moved: the list says whether it is back.
      const why = await d.onePassword?.whyNot(site);
      if (sticks && !why) failed.delete(failKey(taskId, site));
      return sticks && why === "none" ? sticks : why;
    },
    stop: () => unsubscribe(),
  };
}

/** A name someone else may have written (a shared vault's), in a text a model reads: as data, in quotes, on one line. */
const quoted = (s: string) => JSON.stringify(plainName(s));

/** What a task (and the partner) reads about the saved things: names and handles, never values. */
export function savedListText(saved: SavedStore, role: "task" | "partner", problem?: OnePasswordWhy, on: "browser" | "phone" = "browser"): string {
  const text = listText(saved, role, problem);
  return on === "phone" ? text.replaceAll("browser_fill", "phone_fill").replaceAll("browser_ask_to_pay", "phone_ask_to_pay").replaceAll("its first use on a site", "its first use in an app") : text;
}

function listText(saved: SavedStore, role: "task" | "partner", problem?: OnePasswordWhy): string {
  const v = saved.view();
  const lines: string[] = [];
  const sign = v.items.filter((x) => x.kind === "signin");
  const cards = v.items.filter((x) => x.kind === "card");
  if (!sign.length && !cards.length && !v.details.some((x) => x.kept)) return "Nothing is saved in Passwords & cards yet. The user adds sign-ins, cards and their details in Settings › Passwords & cards (zh: 设置 › 密码和银行卡).";
  lines.push(role === "task" ? "Saved by the user (fill with browser_fill by handle; you never see the values):" : "Saved in Passwords & cards (tasks fill these by handle in Ducter's browser, or in an app on a phone; nobody sees the values):");
  for (const s of sign) lines.push(`- ${s.handle}: sign-in for ${s.site}, user ${s.username ? quoted(s.username) : "(not shown)"}${s.in ? `, in 1Password (part "code" fills its one-time code, if it has one)` : ""}${s.okSites?.length ? "" : " (call browser_fill: its first use there asks the user's OK by itself)"}`);
  for (const c of cards) lines.push(`- ${c.handle}: ${c.label}, expires ${c.exp}, name ${c.name} (every payment: browser_ask_to_pay first)`);
  if (problem) lines.push(`- 1Password can't be read just now: ${WHY_TEXT[problem]}. A fill from it gives the user a sign-in card instead; they mend it in Settings › Passwords & cards.`);
  const kept = v.details.filter((x) => x.kept);
  if (kept.length) {
    lines.push("Details:");
    for (const x of kept) lines.push(x.value !== undefined ? `- ${x.handle} = ${x.value}` : `- ${x.handle} (kept; fill only: call browser_fill, its first use on a site asks the user's OK by itself)`);
  }
  return lines.join("\n");
}

export { detailLabel };
