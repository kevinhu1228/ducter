// #528: typing in the conversation's composer redrew the whole app on every keystroke, and a long
// conversation made each key lag on a phone. A keystroke now redraws the composer alone; the app
// redraws only when the draft's emptiness flips (the hello's typing, Send's clear).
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
    expect(redraws).toBe(1);
    // The composer drew itself: its box holds what was typed.
    expect(box().value).toBe(words);
    // Clearing it is a flip again: the app redraws (the hello comes back).
    key("");
    await tick();
    expect(redraws).toBe(2);
    render(null, root as never);
  });
});
