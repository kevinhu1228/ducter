// Web partner drag-to-reorder: pure drag slot math, optimistic App.reorderPartners sync/rollback,
// single-partner zero-chrome invariant, Settings & mobile grip keyboard reorder, and shortcut order.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { PartnerInfo } from "@ducter/protocol/src/partners.ts";
import { partnersWords } from "../src/i18n-partners.ts";
import { clampDragDy, siblingShiftPx, slotStepPx, targetSlotIndex } from "../src/partner-drag.ts";

// ---- lightweight DOM for Preact render & key/click verification ----
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  listeners = new Map<string, ((e: unknown) => void)[]>();
  constructor(public nodeType: number) {}
  get firstChild() {
    return this.childNodes[0] ?? null;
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
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    this.childNodes = [];
    if (v) this.appendChild(new Text_(v));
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
  dispatchEvent(e: Record<string, unknown>) {
    const key = String(e.type).toLowerCase();
    const ev = { ...e, type: key, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
    for (const fn of this.listeners.get(key) ?? []) fn.call(this, ev);
    return true;
  }
}
class Text_ extends Node_ {
  constructor(public data: string) {
    super(3);
  }
  override get textContent() {
    return this.data;
  }
}
class El extends Node_ {
  attrs: Record<string, string> = {};
  onclick: unknown = null;
  onkeydown: unknown = null;
  onpointerdown: unknown = null;
  style: Record<string, unknown> & { setProperty: (k: string, v: string) => void; removeProperty: (k: string) => void };
  dataset: Record<string, string> = {};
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
  setAttribute(k: string, v: string) {
    this.attrs[k] = String(v);
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k: string) {
    delete this.attrs[k];
  }
  get className() {
    return this.attrs.class ?? "";
  }
  set className(v: string) {
    this.attrs.class = v;
  }
  focus() {}
  querySelector(sel: string): El | null {
    const m = /^\[data-partner-grip="([^"]+)"\]$/.exec(sel);
    if (!m) return null;
    return findAll(this, (el) => el.getAttribute("data-partner-grip") === m[1])[0] ?? null;
  }
}

function findAll(root: Node_, pred: (el: El) => boolean): El[] {
  const out: El[] = [];
  const walk = (n: Node_) => {
    if (n instanceof El && pred(n)) out.push(n);
    for (const c of n.childNodes) walk(c);
  };
  walk(root);
  return out;
}

describe("partner-drag pure geometry", () => {
  const rects = [
    { top: 0, bottom: 68 },
    { top: 72, bottom: 140 },
    { top: 144, bottom: 212 },
  ];

  test("targetSlotIndex switches only after crossing sibling midpoint", () => {
    expect(targetSlotIndex(rects, 0, 0)).toBe(0);
    expect(targetSlotIndex(rects, 0, 70)).toBe(0); // centre 104 < 106
    expect(targetSlotIndex(rects, 0, 74)).toBe(1); // centre 108 > 106
    expect(targetSlotIndex(rects, 0, 150)).toBe(2); // centre 184 > 178
    expect(targetSlotIndex(rects, 2, -74)).toBe(1);
    expect(targetSlotIndex(rects, 2, -160)).toBe(0);
    expect(targetSlotIndex([rects[0]!], 0, 100)).toBe(0);
  });

  test("siblingShiftPx moves only rows between fromIndex and overIndex", () => {
    expect(siblingShiftPx(0, 0, 2, 72)).toBe(0);
    expect(siblingShiftPx(1, 0, 2, 72)).toBe(-72);
    expect(siblingShiftPx(2, 0, 2, 72)).toBe(-72);
    expect(siblingShiftPx(0, 2, 0, 72)).toBe(72);
    expect(siblingShiftPx(1, 2, 0, 72)).toBe(72);
    expect(siblingShiftPx(2, 2, 0, 72)).toBe(0);
    expect(siblingShiftPx(1, 1, 1, 72)).toBe(0);
  });

  test("slotStepPx and clampDragDy handle gaps and bounds", () => {
    expect(slotStepPx(rects, 0)).toBe(72);
    expect(slotStepPx(rects, 2)).toBe(72);
    expect(clampDragDy(rects, 0, -100)).toBe(-12);
    expect(clampDragDy(rects, 0, 500)).toBe(212 - 68 + 12);
  });
});

describe("web partner reorder UI & state", () => {
  const saved: Record<string, unknown> = {};
  let render: typeof import("preact").render;
  let A: typeof import("../src/app.ts").A;
  let PartnersSection: typeof import("../src/partners.tsx").PartnersSection;
  let PartnerList: typeof import("../src/partners.tsx").PartnerList;
  let partnerKey: typeof import("../src/partners.tsx").partnerKey;

  beforeAll(async () => {
    const g = globalThis as Record<string, unknown>;
    for (const k of ["document", "window", "HTMLElement", "requestAnimationFrame", "cancelAnimationFrame"]) saved[k] = g[k];
    const head = new El("head");
    const doc = {
      head,
      body: new El("body"),
      createElement: (tag: string) => new El(tag),
      createElementNS: (_ns: string, tag: string) => new El(tag),
      createTextNode: (t: string) => new Text_(t),
      querySelector: () => null,
      addEventListener() {},
      removeEventListener() {},
    };
    g.document = doc;
    g.HTMLElement = El;
    g.requestAnimationFrame = (fn: () => void) => (fn(), 0);
    g.cancelAnimationFrame = () => {};
    g.window = { addEventListener() {}, removeEventListener() {}, innerWidth: 1180 };
    ({ render } = await import("preact"));
    ({ A } = await import("../src/app.ts"));
    ({ PartnersSection, PartnerList, partnerKey } = await import("../src/partners.tsx"));
  });

  afterAll(() => {
    const g = globalThis as Record<string, unknown>;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete g[k];
      else g[k] = v;
    }
  });

  const three = (): PartnerInfo[] => [
    { id: "default", name: "Ducter", look: "sand", asks: 0 },
    { id: "p2", name: "Home", look: "sage", figure: "bun", asks: 0 },
    { id: "p3", name: "Research", look: "sky", figure: "cloud", asks: 0 },
  ];

  test("single partner shows zero drag grips", () => {
    A.partners = [{ id: "default", name: "Ducter", look: "sand", asks: 0 }];
    const root = new El("div");
    render(<PartnersSection at="foot" />, root as unknown as Element);
    expect(findAll(root, (el) => el.className.includes("drag-grip"))).toHaveLength(0);
    render(null, root as unknown as Element);
  });

  test("Settings PartnersSection renders grips for >=2 partners and keyboard ArrowDown/ArrowUp reorders", () => {
    A.partners = three();
    const sent: unknown[] = [];
    const origSend = (A as unknown as { send: (f: unknown) => void }).send;
    (A as unknown as { send: (f: unknown) => void }).send = (f) => sent.push(f);
    try {
      const root = new El("div");
      render(<PartnersSection at="top" />, root as unknown as Element);
      const grips = findAll(root, (el) => el.className.includes("drag-grip"));
      expect(grips).toHaveLength(3);
      expect(grips[0]!.getAttribute("aria-label")).toContain("Ducter");
      // Move Ducter down one slot via keyboard ArrowDown.
      grips[0]!.dispatchEvent({ type: "keydown", key: "ArrowDown" });
      expect(A.partners!.map((p) => p.id)).toEqual(["p2", "default", "p3"]);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ t: "partner_reorder", ids: ["p2", "default", "p3"] });
      render(null, root as unknown as Element);
    } finally {
      (A as unknown as { send: (f: unknown) => void }).send = origSend;
      A.partnerAsk = undefined;
    }
  });

  test("PartnerList has no grips (beside the conversation or on a phone): its rows are dragged themselves", () => {
    A.partners = three();
    const homeRoot = new El("div");
    render(<PartnerList at="home" />, homeRoot as unknown as Element);
    // A phone's list is calm at rest: a finger holds a row to lift it, no grip on every row.
    expect(findAll(homeRoot, (el) => el.className.includes("drag-grip"))).toHaveLength(0);
    expect(findAll(homeRoot, (el) => el.getAttribute("data-partner-row") !== null)).toHaveLength(3);
    render(null, homeRoot as unknown as Element);

    const sideRoot = new El("div");
    render(<PartnerList at="side" />, sideRoot as unknown as Element);
    expect(findAll(sideRoot, (el) => el.className.includes("drag-grip"))).toHaveLength(0);
    render(null, sideRoot as unknown as Element);

    const slimRoot = new El("div");
    render(<PartnerList at="side" slim />, slimRoot as unknown as Element);
    expect(findAll(slimRoot, (el) => el.className.includes("drag-grip"))).toHaveLength(0);
    render(null, slimRoot as unknown as Element);

    const thinRoot = new El("div");
    render(<PartnerList at="side" thin />, thinRoot as unknown as Element);
    expect(findAll(thinRoot, (el) => el.className.includes("drag-grip"))).toHaveLength(0);
    render(null, thinRoot as unknown as Element);
  });

  test("⌥↓ on a row moves it one place (the Mac's same keys); a bare arrow does not", () => {
    A.partners = three();
    const sent: unknown[] = [];
    const origSend = (A as unknown as { send: (f: unknown) => void }).send;
    (A as unknown as { send: (f: unknown) => void }).send = (f) => sent.push(f);
    try {
      const root = new El("div");
      render(<PartnerList at="side" slim />, root as unknown as Element);
      const rows = findAll(root, (el) => el.getAttribute("data-partner-row") !== null);
      rows[1]!.dispatchEvent({ type: "keydown", key: "ArrowDown" });
      expect(sent).toHaveLength(0);
      rows[1]!.dispatchEvent({ type: "keydown", key: "ArrowDown", altKey: true });
      expect(A.partners!.map((p) => p.id)).toEqual(["default", "p3", "p2"]);
      expect(sent[0]).toMatchObject({ t: "partner_reorder", ids: ["default", "p3", "p2"] });
      render(null, root as unknown as Element);
    } finally {
      (A as unknown as { send: (f: unknown) => void }).send = origSend;
      A.partnerAsk = undefined;
    }
  });

  test("optimistic reorder survives in-flight broadcast and reconciles on matching clientId error", () => {
    A.partners = three();
    const sent: Array<{ t: string; ids?: string[]; clientId?: string }> = [];
    const origSend = (A as unknown as { send: (f: unknown) => void }).send;
    (A as unknown as { send: (f: unknown) => void }).send = (f) => sent.push(f as never);
    try {
      A.reorderPartners(["p3", "default", "p2"]);
      const cid = sent[0]!.clientId!;
      expect(A.partners!.map((p) => p.id)).toEqual(["p3", "default", "p2"]);
      // Unrelated broadcast with old order updates metadata without snapping order back.
      (A as unknown as { applyPartners: (f: unknown) => void }).applyPartners({
        t: "partners",
        shown: "default",
        partners: [
          { id: "default", name: "Ducter", look: "sand", asks: 2 },
          { id: "p2", name: "Home", look: "sage", asks: 0 },
          { id: "p3", name: "Research", look: "sky", asks: 1 },
        ],
      });
      expect(A.partners!.map((p) => p.id)).toEqual(["p3", "default", "p2"]);
      expect(A.partners!.find((p) => p.id === "p3")?.asks).toBe(1);
      // Matching clientId with error reconciles back to server order.
      (A as unknown as { applyPartners: (f: unknown) => void }).applyPartners({
        t: "partners",
        shown: "default",
        clientId: cid,
        error: "unknown",
        partners: three(),
      });
      expect(A.partners!.map((p) => p.id)).toEqual(["default", "p2", "p3"]);
    } finally {
      (A as unknown as { send: (f: unknown) => void }).send = origSend;
      A.partnerAsk = undefined;
    }
  });

  test("keyboard shortcuts switch partners in the new reordered sequence", () => {
    A.partners = [
      { id: "p3", name: "Research", look: "sky", asks: 0 },
      { id: "default", name: "Ducter", look: "sand", asks: 0 },
      { id: "p2", name: "Home", look: "sage", asks: 0 },
    ];
    let switched = "";
    const origSwitch = A.switchPartner.bind(A);
    A.switchPartner = (id: string) => {
      switched = id;
    };
    try {
      const ev = {
        ctrlKey: true,
        shiftKey: true,
        altKey: false,
        metaKey: false,
        code: "Digit1",
        preventDefault() {},
      } as unknown as KeyboardEvent;
      partnerKey({ ...ev, ...(process.platform === "darwin" ? { ctrlKey: false, shiftKey: false, altKey: true, metaKey: true } : {}) } as KeyboardEvent);
      expect(switched).toBe("p3");
    } finally {
      A.switchPartner = origSwitch;
    }
  });

  test("i18n partners.reorder key matches zh/en in both web and desktop Go tables", () => {
    expect(partnersWords.zh["partners.reorder"]).toBe("拖动调整%s的顺序");
    expect(partnersWords.en["partners.reorder"]).toBe("Drag to reorder %s");
    const go = readFileSync(new URL("../../desktop/internal/i18n/partners.go", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    const out = { zh: {} as Record<string, string>, en: {} as Record<string, string> };
    for (const m of go.matchAll(/^var (zh|en)\w* = Table\{\n([\s\S]*?)\n\}/gm)) {
      for (const [, k, v] of m[2]!.matchAll(/^\s*"([^"]+)":\s*("(?:[^"\\]|\\.)*"),\s*(?:\/\/.*)?$/gm)) {
        out[m[1] as "zh" | "en"][k!] = JSON.parse(v!);
      }
    }
    expect(out.zh).toEqual(partnersWords.zh);
    expect(out.en).toEqual(partnersWords.en);
  });
});
