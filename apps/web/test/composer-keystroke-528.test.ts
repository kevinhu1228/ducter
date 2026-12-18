// #528: typing in the conversation's composer redrew the whole app on every keystroke, and a long
// conversation made each key lag on a phone. A keystroke now redraws the composer alone; the
// draft's emptiness flipping redraws only the hello (it leans while there are words), never the app.
// Then (HamsteRider-m's trace on #528): the bubbles above still jumped while typing. The box was
// collapsed to auto to measure it, which clamped the conversation's scroll for good; and an IME's
// commit (Pinyin, a voice draft) shrank the box it had just grown. A fake layout below holds both.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { draftRedrawsApp } from "../src/follow.ts";

// ---- a small DOM, just enough for Preact to draw into and for a key and a tap to land ----
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  listeners = new Map<string, ((e: unknown) => void)[]>();
  constructor(public nodeType: number) {}
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): Node_ | null {
    const p = this.parentNode;
    if (!p) return null;
    return p.childNodes[p.childNodes.indexOf(this) + 1] ?? null;
  }
  get previousSibling(): Node_ | null {
    const p = this.parentNode;
    if (!p) return null;
    return p.childNodes[p.childNodes.indexOf(this) - 1] ?? null;
  }
  appendChild(n: Node_) {
    return this.insertBefore(n, null);
  }
  append(...ns: Node_[]) {
    for (const n of ns) this.appendChild(n);
  }
  insertBefore(n: Node_, ref: Node_ | null) {
    if (n.parentNode) n.parentNode.removeChild(n);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) this.childNodes.push(n);
    else this.childNodes.splice(i, 0, n);
    n.parentNode = this;
    return n;
  }
  removeChild(n: Node_) {
    const i = this.childNodes.indexOf(n);
    if (i >= 0) this.childNodes.splice(i, 1);
    n.parentNode = null;
    return n;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  contains(n: Node_ | null): boolean {
    for (let x = n; x; x = x.parentNode) if (x === this) return true;
    return false;
  }
  addEventListener(type: string, fn: (e: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, fn: (e: unknown) => void) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn));
  }
  // Preact's proxy reads the event's own type to find its handler, so the type is the one the
  // listener was registered with (lowercased for a real DOM's `input`, cased for `onKeyDown`).
  // The event bubbles, as a real one does: the sheet's own Escape handler is on an ancestor.
  dispatchEvent(e: { type: string }) {
    const want = e.type.toLowerCase();
    let stop = false;
    const ev = { ...e, target: this, currentTarget: this, preventDefault() {}, stopPropagation() { stop = true; } };
    for (let n: Node_ | null = this; n && !stop; n = n.parentNode) {
      for (const [type, list] of n.listeners) {
        if (type.toLowerCase() !== want) continue;
        ev.type = type;
        ev.currentTarget = n;
        for (const fn of list) fn.call(n, ev);
      }
    }
    return !stop;
  }
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    this.childNodes = [];
    if (v) this.appendChild(new Text_(v));
  }
}
class Text_ extends Node_ {
  constructor(public data: string) {
    super(3);
  }
  override get textContent() {
    return this.data;
  }
  get nodeValue() {
    return this.data;
  }
  set nodeValue(v: string) {
    this.data = v;
  }
}
class El extends Node_ {
  attrs: Record<string, string> = {};
  style: Record<string, unknown> & { setProperty: (k: string, v: string) => void; removeProperty: (k: string) => void };
  dataset: Record<string, string> = {};
  scrollWidth = 0;
  clientWidth = 0;
  scrollHeight = 0;
  clientHeight = 0;
  offsetWidth = 0;
  offsetHeight = 0;
  scrollTop = 0;
  scrollLeft = 0;
  constructor(public localName: string) {
    super(1);
    const st: Record<string, unknown> = {};
    st.setProperty = (k: string, v: string) => void (st[k] = v);
    st.removeProperty = (k: string) => void delete st[k];
    this.style = st as never;
  }
  get nodeName() {
    return this.localName.toUpperCase();
  }
  get children(): El[] {
    return this.childNodes.filter((c): c is El => c instanceof El);
  }
  get tagName() {
    return this.nodeName;
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = String(v);
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k: string) {
    delete this.attrs[k];
  }
  hasAttribute(k: string) {
    return k in this.attrs;
  }
  getBoundingClientRect() {
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  getContext() {
    return { measureText: () => ({ width: 0 }), font: "" } as never;
  }
  focus() {}
  blur() {}
  scrollTo() {}
  scrollIntoView() {}
  animate() {
    return { finished: Promise.resolve(), cancel() {}, onfinish: null };
  }
  closest() {
    return null;
  }
  matches() {
    return false;
  }
  get classList() {
    return { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  all(): El[] {
    const out: El[] = [];
    const walk = (n: Node_) => {
      for (const c of n.childNodes)
        if (c instanceof El) {
          out.push(c);
          walk(c);
        }
    };
    walk(this);
    return out;
  }
}
const doc = {
  createElement: (n: string) => new El(n),
  createElementNS: (_: string, n: string) => new El(n),
  createTextNode: (s: string) => new Text_(s),
  documentElement: new El("html"),
  body: new El("body"),
  head: new El("head"),
  addEventListener() {},
  removeEventListener() {},
  activeElement: null,
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: () => null,
  visibilityState: "visible",
  hasFocus: () => true,
};
const g = globalThis as Record<string, unknown>;
const had = { document: g.document, matchMedia: g.matchMedia, requestAnimationFrame: g.requestAnimationFrame, addEventListener: g.addEventListener, removeEventListener: g.removeEventListener, location: g.location, history: g.history, localStorage: g.localStorage };
g.document = doc;
g.matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
g.requestAnimationFrame ??= (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame ??= (h: number) => clearTimeout(h);
g.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
g.IntersectionObserver ??= g.ResizeObserver;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.getComputedStyle ??= () => ({ getPropertyValue: () => "", fontSize: "16px", lineHeight: "24px", paddingTop: "0px", paddingBottom: "0px", display: "flex", visibility: "visible" });
g.scrollTo ??= () => {};
g.location = { hash: "", pathname: "/app", href: "http://127.0.0.1/app", search: "" };
g.history = { length: 2, state: null, replaceState() {}, pushState() {}, back() {} };
const mem = new Map<string, string>();
g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };

let A: Awaited<typeof import("../src/app.ts")>["A"];
let Composer: Awaited<typeof import("../src/views.tsx")>["Composer"];
let AutoText: Awaited<typeof import("../src/composer.tsx")>["AutoText"];
let useState: typeof import("preact/hooks").useState;
let render: typeof import("preact").render;
let h: typeof import("preact").h;
let orig: { send: typeof A.send; changed: typeof A.changed; L: typeof A.L };

beforeAll(async () => {
  ({ A } = await import("../src/app.ts"));
  orig = { send: A.send, changed: A.changed, L: A.L };
  const { strings } = await import("../src/i18n.ts");
  A.L = strings("zh");
  ({ Composer } = await import("../src/views.tsx"));
  ({ render, h } = await import("preact"));
  ({ AutoText } = await import("../src/composer.tsx"));
  ({ useState } = await import("preact/hooks"));
});

afterAll(() => {
  A.draft = "";
  A.send = orig.send;
  A.changed = orig.changed;
  A.L = orig.L;
  g.document = had.document;
  g.matchMedia = had.matchMedia;
  g.requestAnimationFrame = had.requestAnimationFrame;
  g.addEventListener = had.addEventListener;
  g.removeEventListener = had.removeEventListener;
  g.location = had.location;
  g.history = had.history;
  g.localStorage = had.localStorage;
});

const tick = () => new Promise((r) => setTimeout(r, 10));
type Box = El & { value: string };

describe("#528: a keystroke redraws the composer, not the app", () => {
  test("only the draft's emptiness flipping redraws the app", () => {
    expect(draftRedrawsApp("", "明")).toBe(true);
    expect(draftRedrawsApp("明", "明早")).toBe(false);
    expect(draftRedrawsApp("明早", "")).toBe(true);
    expect(draftRedrawsApp("", "  ")).toBe(false);
    expect(draftRedrawsApp(" ", "a")).toBe(true);
  });

  test("typing a sentence: one app redraw on the first letter, none after; the box keeps every letter", async () => {
    A.draft = "";
    // Only redraws a keystroke itself asks for count: in a full run another file's timer may
    // redraw the app while this one waits between keys.
    let redraws = 0;
    let typing = false;
    A.changed = (() => void (typing && redraws++)) as never;
    const key = (v: string) => {
      box().value = v;
      typing = true;
      try {
        box().dispatchEvent({ type: "input" });
      } finally {
        typing = false;
      }
    };
    const root = new El("div");
    render(h(Composer, {}), root as never);
    await tick();
    // Drawing it may look for this device's voices once; only keystrokes count from here.
    redraws = 0;
    const box = () => root.all().find((e) => e.localName === "textarea") as Box;
    expect(box()).toBeDefined();
    const words = "明早的站会挪到十点";
    for (let i = 1; i <= words.length; i++) {
      key(words.slice(0, i));
      await tick();
    }
    expect(A.draft).toBe(words);
    expect(redraws).toBe(0);
    // The composer drew itself: its box holds what was typed.
    expect(box().value).toBe(words);
    // Clearing it flips the emptiness: the hello redraws itself, the app does not.
    key("");
    await tick();
    expect(redraws).toBe(0);
    expect(box().value).toBe("");
    render(null, root as never);
  });
});

// ---- a fake layout: a phone's conversation standing on the composer ----
// The page is 600 tall; the conversation (the scroller) takes what the composer leaves. Its words
// wrap at 10 characters a line of 24 (no padding, so the cap is five lines, 120). A textarea's
// scrollHeight is its words' height, or its own height when that is taller, as in a browser; its
// height is the one written, or one row while it is auto. Writing it resizes the scroller at once,
// and the scroller clamps its scroll then (a forced layout); the conversation's ResizeObserver only
// sees what is still there at the end of the frame, and holds the end if the size changed.
const LINE = 24;
const PER_LINE = 10;
const PAGE = 600;
const linesOf = (v: string) => Math.max(1, v.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil([...l].length / PER_LINE)), 0));
const feed = { scrollHeight: 3000, clientHeight: PAGE - LINE, scrollTop: 3000 - (PAGE - LINE), seen: PAGE - LINE };
const gapOfFeed = () => feed.scrollHeight - feed.scrollTop - feed.clientHeight;
let boxEl: El | undefined;
const layout = (e: El) => {
  let height = "";
  Object.defineProperty(e.style, "height", {
    get: () => height,
    set(v: string) {
      height = v;
      if (e !== boxEl) return;
      feed.clientHeight = PAGE - (v === "auto" || !v ? LINE : parseFloat(v));
      feed.scrollTop = Math.min(feed.scrollTop, feed.scrollHeight - feed.clientHeight);
    },
    configurable: true,
  });
  Object.defineProperty(e, "scrollHeight", {
    get() {
      const words = linesOf((e as unknown as { value?: string }).value ?? "") * LINE;
      const own = height === "auto" || !height ? LINE : parseFloat(height);
      return Math.max(words, own);
    },
    configurable: true,
  });
};
/** The end of a frame: the conversation's ResizeObserver (useFollow's keepEndOnResize, following). */
const frame = async () => {
  await tick();
  if (feed.clientHeight !== feed.seen) feed.scrollTop = feed.scrollHeight - feed.clientHeight;
  feed.seen = feed.clientHeight;
};

describe("#528: the bubbles above the composer stay put while typing", () => {
  const mount = async (start = "") => {
    const made = doc.createElement;
    const madeNS = doc.createElementNS;
    doc.createElement = (n: string) => {
      const e = made(n);
      if (n === "textarea") layout(e);
      return e;
    };
    // Preact makes its elements with createElementNS.
    doc.createElementNS = (ns: string, n: string) => {
      const e = madeNS(ns, n);
      if (n === "textarea") layout(e);
      return e;
    };
    const root = new El("div");
    let set: (v: string) => void = () => {};
    function Box() {
      const [v, setV] = useState(start);
      set = setV;
      return h(AutoText, { value: v, onInput: setV, placeholder: "跟 Ducter 说点什么…", label: "words" });
    }
    boxEl = undefined;
    render(h(Box, {}), root as never);
    boxEl = root.all().find((e) => e.localName === "textarea");
    feed.clientHeight = feed.seen = PAGE - LINE;
    feed.scrollTop = feed.scrollHeight - feed.clientHeight;
    await frame();
    const box = boxEl as Box;
    const heights: number[] = [];
    const ev = async (type: string, value?: string, isComposing = false) => {
      if (value !== undefined) box.value = value;
      box.dispatchEvent({ type, isComposing } as never);
      await frame();
      heights.push(parseFloat(String(box.style.height)));
      expect({ value: box.value, gap: gapOfFeed() }).toEqual({ value: box.value, gap: 0 });
    };
    return { box, heights, ev, set: (v: string) => set(v), done: () => ((doc.createElement = made), (doc.createElementNS = madeNS), render(null, root as never)) };
  };

  test("growing to five lines and deleting back: the conversation never leaves its end", async () => {
    const m = await mount();
    const words = "明早的站会挪到十点，顺便把发版说明草稿写好，发给王磊看一下报价单的数字对不对，再提醒我换卡";
    for (let i = 1; i <= words.length; i++) await m.ev("input", words.slice(0, i));
    expect(m.heights.at(-1)).toBe(5 * LINE);
    // The box itself is never collapsed to measure it.
    expect(m.box.style.height).not.toBe("auto");
    for (let i = words.length - 1; i >= 0; i--) await m.ev("input", words.slice(0, i));
    expect(m.heights.at(-1)).toBe(LINE);
    m.done();
  });

  test("Pinyin wrapping to a second line and committing back to one: the box stays two lines", async () => {
    const m = await mount();
    await m.ev("input", "我们明天下午三点");
    expect(m.heights.at(-1)).toBe(LINE);
    await m.ev("compositionstart");
    for (const py of ["z", "zh", "zhe", "zheg", "zhege"]) await m.ev("input", `我们明天下午三点${py}`, true);
    expect(m.heights.at(-1)).toBe(2 * LINE);
    // Committed: 这个 is narrower than zhege and fits line one, but the box does not bounce back.
    await m.ev("input", "我们明天下午三点这个", true);
    await m.ev("compositionend");
    expect(m.heights.at(-1)).toBe(2 * LINE);
    // The next segment, and an IME's isComposing:false input between two segments.
    await m.ev("compositionstart");
    await m.ev("input", "我们明天下午三点这个h", true);
    await m.ev("input", "我们明天下午三点这个", false);
    await m.ev("input", "我们明天下午三点这个hui", true);
    await m.ev("input", "我们明天下午三点这个会", true);
    await m.ev("compositionend");
    expect(m.heights.at(-1)).toBe(2 * LINE);
    expect(new Set(m.heights.slice(m.heights.indexOf(2 * LINE)))).toEqual(new Set([2 * LINE]));
    // A deletion that makes the words shorter fits them again.
    await m.ev("input", "我们明天下午三点");
    expect(m.heights.at(-1)).toBe(LINE);
    m.done();
  });

  test("leaving the box after a commit fits it to its words again", async () => {
    const m = await mount();
    await m.ev("input", "我们明天下午三点");
    await m.ev("compositionstart");
    await m.ev("input", "我们明天下午三点zhege", true);
    await m.ev("input", "我们明天下午三点这个", true);
    await m.ev("compositionend");
    expect(m.heights.at(-1)).toBe(2 * LINE);
    // Leaving the box (Preact listens for it as focusout).
    await m.ev("focusout");
    expect(m.heights.at(-1)).toBe(LINE);
    m.done();
  });

  test("an IME that deletes inside its composition (a word re-composed) fits once it commits", async () => {
    const m = await mount();
    await m.ev("input", "hello there my friend");
    expect(m.heights.at(-1)).toBe(3 * LINE);
    await m.ev("compositionstart");
    for (const w of ["frien", "frie", "fri", "fr", "f", ""]) await m.ev("input", `hello there my ${w}`, true);
    expect(m.heights.at(-1)).toBe(3 * LINE);
    await m.ev("compositionend");
    expect(m.heights.at(-1)).toBe(2 * LINE);
    m.done();
  });

  test("words set from outside (a send clears it, a draft comes back) just fit", async () => {
    const m = await mount("一二三四五六七八九十一二三四五六七八九十一");
    expect(parseFloat(String(m.box.style.height))).toBe(3 * LINE);
    m.set("一二三");
    await frame();
    expect(parseFloat(String(m.box.style.height))).toBe(LINE);
    m.set("");
    await frame();
    expect(parseFloat(String(m.box.style.height))).toBe(LINE);
    expect(gapOfFeed()).toBe(0);
    m.done();
  });
});
