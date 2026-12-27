// One task tab as the browser tools and the fill see it (D748): Ducter's scripts run in an
// isolated world of its own (Page.createIsolatedWorld), so the page's scripts can't see them or
// change what they call; and each [number] is the browser's own node id (backendNodeId), held by
// the home in the task's TaskBrowser, never an attribute written into the page. A number stays
// with its node while the document lives; the node gone, changed, or a new document: stale.
//
// D1186: a page is made of documents (Doc): its own, and one for each frame from another
// site, however deep. Each is read and acted on by the same code in a world of its own, with its own
// numbers (from the task's one counter), so what holds on the page holds in its frames. A press in a
// frame goes to the tab at the page's coordinates, after the hit test passes in the frame and at
// that point in every page around it.
import { randomUUID } from "node:crypto";
import type { RefState, RunningBrowser, TaskBrowser } from "./host.ts";
import { DEEP_ACTIVE, locateFunction, MARK, POINT_IN_FRAME, QUIET_EXPRESSION, readExpression, SIG_FUNCTION, type Clip, type FrameSeen } from "./reader.ts";

export type Send = (method: string, params?: object) => Promise<any>;
/** The tab's own session, or (with a session) one of its frames'. */
export type SendTo = (method: string, params?: object, frameSession?: string) => Promise<any>;

export interface ReadResult {
  title: string;
  url: string;
  lines: string[];
  more: boolean;
  /** A viewport read: how many lines of the page it left out. */
  below?: number;
}

/** One document: the page's own, or another site's frame in it. */
export interface Doc {
  frameId: string;
  refs: RefState;
  /** The frame's element in the document around it; none for the page itself. */
  via?: { doc: Doc; node: number };
  send: Send;
  /** Its document's id: another one means another page there. */
  loader(): Promise<string | undefined>;
  /** An expression in Ducter's world there, by value. */
  eval<T = any>(expression: string): Promise<T>;
  /** A function on one of its elements (`this`), by value. */
  call<T = any>(objectId: string, fn: string, args?: unknown[]): Promise<T>;
  /** The boxes of one code this one is the first of (n of them, a character each), itself among them; none when it is an ordinary field. */
  boxes(objectId: string, n: number): Promise<{ objectId: string; node: number }[]>;
  /** How long it has been quiet (no DOM change, no request finishing), in ms. */
  quiet(): Promise<{ quiet: number; ready: string }>;
  /** Mark a node as filled from saved (D191). */
  markFilled(node: number): void;
}

export interface PageEl {
  objectId: string;
  node: number;
  doc: Doc;
}

export interface Page {
  /** The tab's session: input, navigation, pictures. */
  send: Send;
  targetId: string;
  /** The page's own document. */
  top: Doc;
  eval<T = any>(expression: string): Promise<T>;
  /** The page as text with [numbers], its frames in place; `viewport` keeps only what is on screen. */
  read(o?: { maxLines?: number; viewport?: boolean }): Promise<ReadResult>;
  /** The element behind [n], checked to be the one that was read; else stale. */
  el(ref: number): Promise<PageEl>;
  /** Its facts (reader.ts locateEl), with x and y in the tab's own viewport and the hit test passed all the way up. */
  locate(at: PageEl, scroll: boolean): Promise<any>;
  /** Move the pointer over it. In a frame, false until the frame itself says it came: a frame that has just been drawn isn't sent the pointer yet, and a press then would land on the page around it. */
  point(at: PageEl, x: number, y: number): Promise<boolean>;
  /** What has the focus, through frames; "unseen" when it is in one Ducter can't look into. */
  active(): Promise<{ doc: Doc; objectId: string } | "unseen" | undefined>;
  /** A frame of this page asks for a card's number or code. */
  asksCard(): boolean;
  /** The addresses of the documents that asked for one at the last read: the page's own first, then its frames'. */
  cardUrls(): Promise<string[]>;
  /** The page's quiet clock, with its young frames'. */
  quiet(): Promise<{ quiet: number; ready: string }>;
  release(): Promise<void>;
}

/** The session Chrome gave a frame of this tab, for `openPage`. */
export const frameSessions = (b: Pick<RunningBrowser, "frames">, tab: string) => (frameId: string): string | undefined => {
  const f = b.frames?.get(frameId);
  return f?.tab === tab ? f.sessionId : undefined;
};

/** Frames inside frames, frames on a page, and lines from each: enough for a widget, not for a wall of ads. */
const DEEP = 4;
const FRAMES = 12;
const FRAME_LINES = 120;

/**
 * An "are you human" check in a frame (reCAPTCHA, hCaptcha, Turnstile, Arkose, GeeTest, DataDome): the
 * person's own step, so its inside is never read or pressed, by its address alone.
 */
export function humanCheck(url: string): boolean {
  try {
    const u = new URL(url);
    const h = u.hostname;
    return (
      /(^|\.)(hcaptcha\.com|recaptcha\.net|arkoselabs\.com|funcaptcha\.com|geetest\.com|captcha-delivery\.com|captcha\.qq\.com|captcha\.gtimg\.com)$/.test(h) ||
      h === "challenges.cloudflare.com" ||
      (/(^|\.)google\.[a-z.]+$/.test(h) && u.pathname.startsWith("/recaptcha/")) ||
      /(^|[./_-])captcha([./_-]|$)/i.test(h + u.pathname)
    );
  } catch {
    return false;
  }
}
const hostName = (url: string): string => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

const GROUP = "ducter";
/** From one box of a code: the n boxes of it, from the nearest parent that holds as many. */
const BOXES_FUNCTION = `function (n) {
  const one = (e) => e.tagName === "INPUT" && e.maxLength === 1 && e.type !== "hidden";
  if (!one(this)) return [];
  for (let up = this.parentElement; up; up = up.parentElement) {
    const all = [...up.querySelectorAll("input")].filter(one);
    if (all.length >= n) return all.length === n && all[0] === this ? all : [this];
  }
  return [this];
}`;

export const stale = (ref: number, why: string) => new Error(`[${ref}] is stale: ${why}. browser_read again and use the new number.`);

function threw(r: any): Error | undefined {
  if (!r?.exceptionDetails) return undefined;
  return new Error(`the page threw: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "error"}`.slice(0, 300));
}

export function refsOf(tb: TaskBrowser, targetId: string): RefState {
  const all = (tb.refs ??= new Map());
  let r = all.get(targetId);
  // Numbers run on across the task's tabs and pages: an old one never names a new element.
  if (!r) all.set(targetId, (r = { counter: (tb.refCounter ??= { n: 0 }), byNode: new Map(), nodes: new Map(), filled: new Set() }));
  return r;
}

const reset = (r: RefState, loader: string | undefined) => {
  r.loader = loader;
  r.world = undefined;
  r.card = false;
  r.byNode.clear();
  r.nodes.clear();
  r.filled.clear();
};

/** What an evaluation answers when the world it ran in isn't Ducter's (its document went, and the number now names another). */
const LOST = "\u0001lost";
/** An element that is a frame this document can't look into. */
const SHUT_FRAME = `function () { let d = null; try { d = this.contentDocument; } catch { d = null; } return /^i?frame$/i.test(this.tagName) && !d; }`;
const ARM_MOVE = `function () { const w = this.ownerDocument.defaultView; const g = globalThis; g.__ducterMoved = false; const on = (e) => { if (e.isTrusted) { g.__ducterMoved = true; w.removeEventListener("mousemove", on, true); } }; w.addEventListener("mousemove", on, true); }`;
const SCROLL_TO = `function () { this.scrollIntoView({ block: "center", inline: "center" }); }`;

/** What one document's read gave, with its frames' reads, before its numbers are given out. */
interface Got {
  doc: Doc;
  v: any;
  nodes: (number | undefined)[];
  kids: ({ got: Got } | { line: string })[];
}

export function openPage(sendTo: SendTo, tb: TaskBrowser, targetId: string, sessionOf: (frameId: string) => string | undefined = () => undefined): Page {
  const makeDoc = (key: string, frameId: string, via?: Doc["via"]): Doc => {
    const refs = refsOf(tb, key);
    // Chrome runs another site's frame apart, with a session of its own; one it keeps in the same
    // process (a sister subdomain, a sandboxed frame) answers on the session around it.
    const send: Send = (m, p = {}) => {
      const s = via ? sessionOf(frameId) : undefined;
      return s ? sendTo(m, p, s) : via ? via.doc.send(m, p) : sendTo(m, p);
    };
    const world = async (fresh = false): Promise<number | undefined> => {
      if (!fresh && refs.world) return refs.world;
      const r = await send("Page.createIsolatedWorld", { frameId, worldName: "ducter", grantUniveralAccess: false }).catch(() => undefined);
      refs.world = typeof r?.executionContextId === "number" ? r.executionContextId : undefined;
      if (refs.world) {
        // The world's number can come to name another once its document goes (each renderer counts
        // from 1), so it carries a mark no page can know, and every script checks it first.
        const mark = randomUUID();
        await send("Runtime.evaluate", { expression: `globalThis.__ducterMark = ${JSON.stringify(mark)}; 1`, contextId: refs.world });
        refs.mark = mark;
      }
      return refs.world;
    };
    /** Runtime.evaluate in Ducter's world; a world that went with its document is made again once. */
    const evaluate = async (expression: string, byValue: boolean): Promise<any> => {
      for (let attempt = 0; ; attempt++) {
        const contextId = await world(attempt > 0);
        if (!contextId && via) throw new Error("that frame is no longer on the page");
        try {
          const r = await send("Runtime.evaluate", { expression: contextId ? `globalThis.__ducterMark === ${JSON.stringify(refs.mark)} ? (${expression}) : ${JSON.stringify(LOST)}` : expression, returnByValue: byValue, awaitPromise: true, objectGroup: GROUP, ...(contextId ? { contextId } : {}) });
          const e = threw(r);
          if (e) throw e;
          if (r?.result?.value === LOST) throw new Error("lost its context");
          return r?.result;
        } catch (e) {
          if (attempt === 0 && contextId && /context/i.test((e as Error).message)) continue;
          throw e;
        }
      }
    };
    const call = async (objectId: string, fn: string, args: unknown[] = []) => {
      const r = await send("Runtime.callFunctionOn", { objectId, functionDeclaration: fn, arguments: args.map((value) => ({ value })), returnByValue: true, awaitPromise: true });
      const e = threw(r);
      if (e) throw e;
      return r?.result?.value;
    };
    /** Its document's id: another one means another page there. */
    const loader = async (): Promise<string | undefined> => {
      const root = (await send("Page.getFrameTree").catch(() => undefined))?.frameTree;
      if (!via) return root?.frame?.loaderId;
      const find = (t: any): string | undefined => (t?.frame?.id === frameId ? t.frame.loaderId : (t?.childFrames ?? []).map(find).find(Boolean));
      return find(root);
    };
    /** A node there, as an object in Ducter's world. */
    const resolve = async (node: number): Promise<string | undefined> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const contextId = await world(attempt > 0);
        const r = await send("DOM.resolveNode", { backendNodeId: node, objectGroup: GROUP, ...(contextId ? { executionContextId: contextId } : {}) }).catch(() => undefined);
        if (r?.object?.objectId) return r.object.objectId;
      }
      return undefined;
    };
    /** The elements an array in Ducter's world holds, as the browser's own nodes. */
    const nodesIn = async (array: string): Promise<any[]> => {
      const arr = await evaluate(array, false);
      if (!arr?.objectId) return [];
      const props = await send("Runtime.getProperties", { objectId: arr.objectId, ownProperties: true });
      const items = ((props?.result ?? []) as any[]).filter((p) => /^\d+$/.test(p.name) && p.value?.objectId);
      const got = await Promise.all(items.map((p) => send("DOM.describeNode", { objectId: p.value.objectId }).then((d: any) => d?.node, () => undefined)));
      const out: any[] = [];
      items.forEach((p, k) => (out[Number(p.name)] = got[k]));
      return out;
    };
    const doc: InnerDoc = {
      frameId,
      key,
      refs,
      ...(via ? { via } : {}),
      send,
      evaluate,
      loader,
      resolve,
      nodesIn,
      call,
      eval: async (expression) => (await evaluate(expression, true))?.value,
      async boxes(objectId, n) {
        const r = await send("Runtime.callFunctionOn", { objectId, functionDeclaration: BOXES_FUNCTION, arguments: [{ value: n }], returnByValue: false, objectGroup: GROUP }).catch(() => undefined);
        if (!r?.result?.objectId) return [];
        const props = await send("Runtime.getProperties", { objectId: r.result.objectId, ownProperties: true }).catch(() => undefined);
        const items = ((props?.result ?? []) as any[]).filter((p) => /^\d+$/.test(p.name) && p.value?.objectId).sort((a, b) => a.name - b.name);
        const out: { objectId: string; node: number }[] = [];
        for (const p of items) {
          const node = (await send("DOM.describeNode", { objectId: p.value.objectId }).catch(() => undefined))?.node?.backendNodeId;
          if (typeof node === "number") out.push({ objectId: p.value.objectId, node });
        }
        return out;
      },
      async quiet() {
        return ((await doc.eval(QUIET_EXPRESSION).catch(() => undefined)) as { quiet: number; ready: string } | undefined) ?? { quiet: 0, ready: "loading" };
      },
      markFilled: (node) => void refs.filled.add(node),
    };
    return doc;
  };

  interface InnerDoc extends Doc {
    key: string;
    evaluate(expression: string, byValue: boolean): Promise<any>;
    resolve(node: number): Promise<string | undefined>;
    nodesIn(array: string): Promise<any[]>;
  }

  const top = makeDoc(targetId, targetId) as InnerDoc;
  const frameKeys = () => [...(tb.refs?.keys() ?? [])].filter((k) => k.startsWith(`${targetId}/`));
  const dropFrames = () => frameKeys().forEach((k) => tb.refs!.delete(k));

  /** The document inside a frame's element (as DOM.describeNode gives it), once Chrome lets it be reached. */
  const inside = async (around: InnerDoc, frame: { frameId?: string; backendNodeId?: number } | undefined): Promise<InnerDoc | undefined> => {
    const { frameId, backendNodeId: node } = frame ?? {};
    if (!frameId || node == null) return undefined;
    const key = `${targetId}/${frameId}`;
    const doc = makeDoc(key, frameId, { doc: around, node }) as InnerDoc;
    for (let i = 0; i < 5; i++) {
      if (sessionOf(frameId) || (await doc.loader())) {
        doc.refs.via = { key: around.key, node, frameId };
        return doc;
      }
      await Bun.sleep(80); // a frame that just came is attached a moment later
    }
    tb.refs?.delete(key);
    return undefined;
  };

  /** A document this tab's reads have been in, by its key. */
  const docAt = (key: string): InnerDoc | undefined => {
    if (key === targetId) return top;
    const via = tb.refs?.get(key)?.via;
    const around = via && docAt(via.key);
    return around && (makeDoc(key, via.frameId, { doc: around, node: via.node }) as InnerDoc);
  };

  /** The frame's element around a document, checked to hold that very frame still. */
  const holder = async (doc: InnerDoc): Promise<string | undefined> => {
    const around = doc.via!.doc as InnerDoc;
    const objectId = await around.resolve(doc.via!.node);
    if (!objectId) return undefined;
    const d = await around.send("DOM.describeNode", { objectId }).catch(() => undefined);
    return d?.node?.frameId === doc.frameId ? objectId : undefined;
  };

  /** Read a document and, in place, the frames in it that it can't look into. */
  const gather = async (doc: InnerDoc, maxLines: number, viewport: boolean | Clip, budget: { frames: number; seen: Set<string> }, depth: number): Promise<Got> => {
    const v = (await doc.evaluate(readExpression(maxLines, viewport), true))?.value;
    if (!v) throw new Error("the page couldn't be read");
    const l = await doc.loader();
    if (l !== doc.refs.loader) {
      const { world, mark } = doc.refs;
      reset(doc.refs, l);
      Object.assign(doc.refs, { world, mark }); // the world the read just ran in is this document's
      if (!doc.via) dropFrames();
    }
    doc.refs.card = Number(v.cards) > 0;
    const seen: FrameSeen[] = Array.isArray(v.frames) ? v.frames : [];
    // Each element the read handed back, to the browser's own node id.
    const [els, frameEls] = await Promise.all([Number(v.count) ? doc.nodesIn("globalThis.__ducterEls") : [], seen.length ? doc.nodesIn("globalThis.__ducterFrames") : []]);
    const kids = await Promise.all(
      seen.map(async (f, i): Promise<Got["kids"][number]> => {
        const shut = { line: `(a frame from ${f.host || "this page"}: its inside can't be read)` };
        const check = (h: string) => ({ line: `(an "are you human" check from ${h}: the user's own step, never yours: browser_ask_sign_in with step)` });
        if (humanCheck(f.src)) return check(f.host);
        if (depth >= DEEP || budget.frames-- <= 0) return shut;
        const c = v.clip as Clip;
        const part: Clip = { left: (c.left - f.left) / f.sx, top: (c.top - f.top) / f.sy, right: (Math.min(c.right, f.left + f.width) - f.left) / f.sx, bottom: (Math.min(c.bottom, f.top + f.height) - f.top) / f.sy };
        try {
          const d = await inside(doc, frameEls[i]);
          if (!d) return shut;
          budget.seen.add(d.key);
          const url = String(await d.eval("location.href"));
          if (humanCheck(url)) return tb.refs?.delete(d.key), check(hostName(url));
          return { got: await gather(d, FRAME_LINES, viewport ? { ...part, left: Math.max(0, part.left), top: Math.max(0, part.top) } : false, budget, depth + 1) };
        } catch (e) {
          if (/user's turn/.test((e as Error).message)) throw e; // the person took the browser: nothing of the page
          return shut;
        }
      }),
    );
    return { doc, v, nodes: els.map((n) => n?.backendNodeId as number | undefined), kids };
  };

  /** Its lines, numbered, each frame's in its place. */
  const lay = (g: Got): string[] => {
    const { refs } = g.doc;
    const sigs: string[] = Array.isArray(g.v.sigs) ? g.v.sigs.map(String) : [];
    const re = new RegExp(`\\[${MARK}(\\d+)${MARK}\\]`, "g");
    const frame = new RegExp(`^${MARK}f(\\d+)${MARK}$`);
    return (Array.isArray(g.v.lines) ? g.v.lines.map(String) : []).flatMap((line: string): string[] => {
      const f = frame.exec(line);
      if (f) {
        const kid = g.kids[Number(f[1])];
        if (!kid) return [];
        if ("line" in kid) return [kid.line];
        const from = hostName(String(kid.got.v.url)) || "this page";
        const lines = lay(kid.got);
        while (lines.at(-1) === "") lines.pop();
        return lines.some(Boolean) ? [`(a frame from ${from}:)`, ...lines, `(end of the frame from ${from})`] : [`(a frame from ${from}, with nothing to read)`];
      }
      let filled = false;
      const out = line.replace(re, (_m, i: string) => {
        const node = g.nodes[Number(i)];
        if (node == null) return "[?]";
        let ref = refs.byNode.get(node);
        if (ref == null) refs.byNode.set(node, (ref = ++refs.counter.n));
        refs.nodes.set(ref, { node, sig: sigs[Number(i)] ?? "" });
        filled ||= refs.filled.has(node);
        return `[${ref}]`;
      });
      // D191: a field filled from saved stays hidden even if the page dropped its mark.
      return [filled && !out.includes("(filled from saved") ? out.replace(/ = ".*"$/, "") + " (filled from saved; hidden)" : out];
    });
  };
  const sum = (g: Got, f: (v: any) => number): number => f(g.v) + g.kids.reduce((a, k) => a + ("got" in k ? sum(k.got, f) : 0), 0);

  const page: Page = {
    send: top.send,
    targetId,
    top,
    eval: top.eval,
    async read(o = {}) {
      try {
        const seen = new Set<string>();
        const g = await gather(top, o.maxLines ?? 600, !!o.viewport, { frames: FRAMES, seen }, 0);
        // The whole page was read: a frame it no longer has is forgotten (never one filled from saved).
        if (!o.viewport) for (const k of frameKeys()) if (!seen.has(k) && !tb.refs!.get(k)!.filled.size) tb.refs!.delete(k);
        const lines = lay(g);
        return { title: String(g.v.title ?? ""), url: String(g.v.url ?? ""), lines, more: !!g.v.more, ...(o.viewport ? { below: sum(g, (v) => Number(v.below) || 0) } : {}) };
      } finally {
        await page.release();
      }
    },
    async el(ref) {
      const key = [targetId, ...frameKeys()].find((k) => tb.refs!.get(k)?.nodes.has(ref));
      const doc = key && docAt(key);
      if (!doc) {
        if (ref <= top.refs.counter.n) throw stale(ref, "it was on a page this tab has left, or in another tab");
        throw new Error(`there is no [${ref}] in what you've read of this page: browser_read, then use a number from it`);
      }
      const have = doc.refs.nodes.get(ref)!;
      for (let d = doc; ; d = d.via.doc as InnerDoc) {
        const l = await d.loader();
        if ((d.via && !l) || (l && d.refs.loader && l !== d.refs.loader)) throw stale(ref, d.via ? "the frame it was in has gone to another page since you read it" : "this tab has gone to another page since you read it");
        if (!d.via) break;
        if (!(await holder(d))) throw stale(ref, "the frame it was in is no longer on the page");
      }
      const objectId = await doc.resolve(have.node);
      if (!objectId) throw stale(ref, "it is no longer on the page");
      const sig = await doc.call(objectId, SIG_FUNCTION).catch(() => null);
      if (sig == null) throw stale(ref, "it is no longer on the page");
      if (sig !== have.sig) throw stale(ref, "it changed since you read it (the page re-drew it, or it now says something else)");
      return { objectId, node: have.node, doc };
    },
    async locate(at, scroll) {
      for (let attempt = 0; ; attempt++) {
        const out: any = await at.doc.call(at.objectId, locateFunction(), [scroll]);
        if (!out || out.gone) return { gone: true };
        // D446, across frames: a form's pay button beside a card form another site serves.
        if (out.pay?.frameForm && page.asksCard()) out.pay.cardForm = true;
        let off = false;
        for (let d = at.doc as InnerDoc; d.via; d = d.via.doc as InnerDoc) {
          const frame = await holder(d);
          const p: any = frame && (await d.via.doc.call(frame, POINT_IN_FRAME, [out.x, out.y]));
          if (!p || p.gone) return { gone: true };
          off ||= !p.inView;
          if (out.reaches && !p.reaches) out.covered = p.covered;
          Object.assign(out, { x: p.x, y: p.y, vw: p.vw, vh: p.vh, visible: out.visible && p.visible, reaches: out.reaches && p.reaches });
        }
        if (!off || !scroll || attempt) return out;
        await at.doc.call(at.objectId, SCROLL_TO); // the pages around it scroll too, a moment later
        await Bun.sleep(80);
      }
    },
    async point(at, x, y) {
      const move = (dx: number) => top.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + dx, y, button: "none" });
      if (!at.doc.via) return void (await move(0)), true;
      await at.doc.call(at.objectId, ARM_MOVE);
      for (let i = 0; i < 20; i++) {
        await move(-1);
        await move(0);
        if (await at.doc.eval("globalThis.__ducterMoved === true")) return true;
        // Chrome routes the pointer by the frame's last drawn place; now and then a new one is never
        // drawn until something asks for a picture (1 in 60 first presses on a busy Mac).
        if (i % 5 === 1) await top.send("Page.captureScreenshot", { format: "jpeg", quality: 1, clip: { x: 0, y: 0, width: 1, height: 1, scale: 1 } }).catch(() => {});
        await Bun.sleep(100);
      }
      return false;
    },
    async active() {
      for (let doc = top, i = 0; i <= DEEP; i++) {
        const r = await doc.evaluate(DEEP_ACTIVE, false);
        if (!r?.objectId) return undefined;
        if (!(await doc.call(r.objectId, SHUT_FRAME))) return { doc, objectId: r.objectId };
        const node = (await doc.send("DOM.describeNode", { objectId: r.objectId }).catch(() => undefined))?.node;
        const next = await inside(doc, node);
        if (!next || humanCheck(String(await next.eval("location.href").catch(() => "")))) return "unseen";
        doc = next;
      }
      return "unseen";
    },
    asksCard: () => frameKeys().some((k) => tb.refs!.get(k)!.card),
    async cardUrls() {
      const docs = [top, ...frameKeys().map((k) => docAt(k))].filter((x): x is InnerDoc => !!x?.refs.card);
      return Promise.all(docs.map(async (x) => String((await x.eval("location.href").catch(() => "")) ?? "")));
    },
    async quiet() {
      // A frame that has been up a while (an ad that never rests) doesn't hold the page.
      const young = `(() => { const q = ${QUIET_EXPRESSION}; return performance.now() < 3000 ? q.quiet : null; })()`;
      const [main, ...frames] = await Promise.all([top.quiet(), ...frameKeys().slice(0, 6).map((k) => docAt(k)?.eval<number | null>(young).catch(() => null))]);
      return { ...main!, quiet: Math.min((main as { quiet: number }).quiet, ...frames.filter((n): n is number => typeof n === "number")) } as { quiet: number; ready: string };
    },
    async release() {
      const sends = [top.send, ...frameKeys().map((k) => docAt(k)?.send)];
      await Promise.all(sends.map((s) => s?.("Runtime.releaseObjectGroup", { objectGroup: GROUP }).catch(() => {})));
    },
  };
  return page;
}
