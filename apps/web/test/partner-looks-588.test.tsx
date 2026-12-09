// D-PENDING-588 (#588): Settings › 伙伴, a partner's open row. Its figure is a button that opens
// D867's viewer on its six states (it changes nothing); the figures and the colours rest behind
// 换个样子 / Change look; with figures of the person's own the picker is two groups, theirs first,
// never one wall of every figure. The Mac draws the same (partner_looks_588_test.go).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { CustomFigureInfo, PartnerInfo } from "@ducter/protocol/src/partners.ts";

// ---- a small DOM, just enough for Preact to draw into and for a tap to land ----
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
    const key = type.toLowerCase();
    const list = this.listeners.get(key) ?? [];
    list.push(fn);
    this.listeners.set(key, list);
  }
  removeEventListener(type: string, fn: (e: unknown) => void) {
    const key = type.toLowerCase();
    this.listeners.set(key, (this.listeners.get(key) ?? []).filter((f) => f !== fn));
  }
  dispatchEvent(e: { type: string }) {
    const key = e.type.toLowerCase();
    const ev = { ...e, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
    for (const fn of this.listeners.get(key) ?? []) fn.call(this, ev);
    return true;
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
    const go = (n: Node_) => {
      for (const c of n.childNodes)
        if (c instanceof El) {
          out.push(c);
          go(c);
        }
    };
    go(this);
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
let strings: Awaited<typeof import("../src/i18n.ts")>["strings"];
let PartnersSection: Awaited<typeof import("../src/partners.tsx")>["PartnersSection"];
let FigurePick: Awaited<typeof import("../src/partners.tsx")>["FigurePick"];
let render: typeof import("preact").render;
let h: typeof import("preact").h;
let keep: { partners: unknown; figures: unknown; setPartner: unknown; viewer: unknown; changed: unknown; L: unknown };

beforeAll(async () => {
  ({ A } = await import("../src/app.ts"));
  ({ strings } = await import("../src/i18n.ts"));
  await import("../src/views.tsx");
  ({ PartnersSection, FigurePick } = await import("../src/partners.tsx"));
  ({ render, h } = await import("preact"));
  keep = { partners: A.partners, figures: A.customFigures, setPartner: A.setPartner, viewer: A.viewer, changed: A.changed, L: A.L };
});

afterAll(() => {
  Object.assign(A, { partners: keep.partners, customFigures: keep.figures, setPartner: keep.setPartner, viewer: keep.viewer, changed: keep.changed, L: keep.L });
  g.document = had.document;
  g.matchMedia = had.matchMedia;
  g.requestAnimationFrame = had.requestAnimationFrame;
  g.addEventListener = had.addEventListener;
  g.removeEventListener = had.removeEventListener;
  g.location = had.location;
  g.history = had.history;
  g.localStorage = had.localStorage;
});

const MOCHI: CustomFigureInfo = { slug: "mochi", name: "糯米", air: "软乎乎的", tint: "none", poses: ["idle", "working", "done"], format: "png" };
// A look kept on disk after a redraw (D860), its name long enough to need two lines.
const FIRST: CustomFigureInfo = { slug: "mochi-first", name: "糯米团子最早那一版", tint: "none", poses: ["idle"], format: "png" };
const PS = [
  { id: "default", name: "Ducter", look: "sand", asks: 0 },
  { id: "p2", name: "小家", look: "sage", figure: "mochi", about: "家里的事、看病、孩子", asks: 0 },
] as unknown as PartnerInfo[];

const tick = () => new Promise((r) => setTimeout(r, 5));
const cls = (e: El, c: string) => (e.attrs.class ?? "").split(" ").includes(c);
const byClass = (root: El, c: string) => root.all().filter((e) => cls(e, c));
const button = (root: El, label: string) => root.all().find((e) => e.localName === "button" && (e.attrs["aria-label"] ?? e.textContent).includes(label));

async function draw(figures: CustomFigureInfo[]) {
  const sets: { id: string; patch: unknown }[] = [];
  A.L = strings("zh");
  A.partners = PS;
  A.customFigures = new Map(figures.map((f) => [f.slug, f]));
  A.viewer = undefined;
  A.setPartner = ((id: string, patch: unknown) => void sets.push({ id, patch })) as never;
  const root = new El("div");
  const draw = () => render(h(PartnersSection, { at: "top" }), root as never);
  A.changed = (() => draw()) as never;
  draw();
  await tick();
  return { root, sets, done: () => render(null, root as never) };
}

describe("a partner's open row (#588)", () => {
  test("its look rests behind 换个样子; its figure opens large and changes nothing", async () => {
    const { root, sets, done } = await draw([MOCHI, FIRST]);
    button(root, "修改，小家")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(byClass(root, "partner-editing").length).toBe(1);
    // Open, the row is its name and what it looks after; no figure wall, no colours.
    expect(byClass(root, "fig-pick").length).toBe(0);
    expect(byClass(root, "fig-groups").length).toBe(0);
    expect(byClass(root, "look-pick").length).toBe(0);
    expect(root.textContent).toContain("它的样子");
    expect(byClass(root, "partner-look-now")[0]!.textContent).toBe("糯米");
    const change = button(root, "换个样子")!;
    expect(change.attrs["aria-expanded"]).toBe("false");

    // The figure it wears: D867's pose cell, heard as 放大看 and whose it is.
    const face = byClass(root, "partner-face")[0]!;
    expect(face.attrs["data-pose-tile"]).toBe("partner:p2:idle");
    const zoom = face.all().find((e) => e.localName === "button")!;
    expect(zoom.attrs["aria-label"]).toContain("放大看");
    expect(zoom.attrs["aria-label"]).toContain("小家");
    zoom.dispatchEvent({ type: "Click" });
    await tick();
    const v = A.viewer!;
    expect(v.poses?.card).toBe("partner:p2");
    expect(v.poses?.name).toBe("小家");
    expect(v.poses?.wear).toEqual({ figure: "mochi", look: "sage" });
    expect(v.poses?.list).toEqual(["idle", "working", "needsyou", "waiting", "done", "napping"]);
    expect(v.index).toBe(0);
    expect(v.items.length).toBe(0);
    // Stepped to another pose, the face it goes back into is named by it.
    v.index = 4;
    A.changed();
    await tick();
    expect(byClass(root, "partner-face")[0]!.attrs["data-pose-tile"]).toBe("partner:p2:done");
    A.viewer = undefined;
    expect(sets).toEqual([]);

    // 换个样子 opens two groups: the person's own first (both folders), then the six.
    change.dispatchEvent({ type: "Click" });
    await tick();
    expect(button(root, "换个样子")!.attrs["aria-expanded"]).toBe("true");
    const groups = byClass(root, "fig-groups");
    expect(groups.length).toBe(1);
    expect(groups[0]!.attrs.role).toBe("radiogroup");
    expect(byClass(root, "fig-group").map((e) => e.textContent)).toEqual(["你加的样子", "自带的样子"]);
    const [yours, six] = byClass(root, "fig-pick");
    expect(cls(yours!, "yours")).toBe(true);
    expect(yours!.children.map((c) => c.attrs["data-figure"])).toEqual(["mochi", "mochi-first"]);
    expect(six!.children.map((c) => c.attrs["data-figure"])).toEqual(["pebble", "bun", "sprout", "cloud", "cube", "bean"]);
    expect(yours!.children[0]!.attrs["aria-checked"]).toBe("true");
    // A custom figure that keeps its own colours has no colour row (D791 (e)).
    expect(byClass(root, "look-pick").length).toBe(0);
    // A pick still takes at once.
    yours!.children[1]!.dispatchEvent({ type: "Click" });
    await tick();
    expect(sets).toEqual([{ id: "p2", patch: { figure: "mochi-first" } }]);
    done();
  });

  test("no figure of the person's own: the six alone, and the colours, behind 换个样子", async () => {
    const { root, done } = await draw([]);
    button(root, "修改，Ducter")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(byClass(root, "fig-pick").length).toBe(0);
    expect(byClass(root, "partner-look-now")[0]!.textContent).toBe("小石子");
    button(root, "换个样子")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(byClass(root, "fig-groups").length).toBe(0);
    const picks = byClass(root, "fig-pick");
    expect(picks.length).toBe(1);
    expect(picks[0]!.attrs.role).toBe("radiogroup");
    expect(picks[0]!.children.length).toBe(6);
    expect(byClass(root, "look-pick").length).toBe(1);
    done();
  });

  test("the add form's meeting never shows the person's folders", () => {
    A.customFigures = new Map([["mochi", MOCHI]]);
    const v = FigurePick({ value: "bun", onPick: () => {}, own: true }) as unknown as { props: { class: string; children: unknown[] } };
    expect(v.props.class).toBe("fig-pick");
    expect(v.props.children.length).toBe(6);
  });
});
