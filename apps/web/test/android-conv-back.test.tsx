// Android conversation edge-swipe / system Back navigation & Predictive Back bridge sync:
// - In multi-partner Conversation on a phone (or foldable split), Back steps up to PartnerList
//   instead of returning false and exiting straight to the Android launcher (D513 + D573).
// - In-conversation layers/popovers/lightboxes/quote-note/subject-lens unwind one step at a time
//   before leaving Conversation; only root level (PartnerList, or single-partner Conversation with
//   no layers) returns false so Android exits to desktop.
// - syncBack() pushes deduplicated `{ t: "back", can }` updates to the Android shell so Android
//   13+/14+ Predictive Back animates back-to-home only at root.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Listener = (e: { key?: string; defaultPrevented?: boolean; preventDefault?: () => void; stopPropagation?: () => void }) => void;

class MockEl {
  listeners = new Map<string, Set<Listener>>();
  constructor(
    public selector: string,
    public children: MockEl[] = [],
  ) {}
  addEventListener(type: string, fn: Listener) {
    let s = this.listeners.get(type);
    if (!s) this.listeners.set(type, (s = new Set()));
    s.add(fn);
  }
  contains(n: unknown): boolean {
    return n === this || this.children.some((c) => c.contains(n));
  }
  dispatchEvent(ev: { type?: string; key?: string; bubbles?: boolean; stopped?: boolean }) {
    for (const fn of this.listeners.get(ev.type ?? "keydown") ?? []) fn(ev);
    if (ev.bubbles && !ev.stopped) {
      for (const fn of winListeners.get(ev.type ?? "keydown") ?? []) fn(ev);
    }
    return true;
  }
}

const g = globalThis as Record<string, unknown>;
const had = {
  document: g.document,
  matchMedia: g.matchMedia,
  location: g.location,
  history: g.history,
  localStorage: g.localStorage,
  scrollTo: g.scrollTo,
  KeyboardEvent: g.KeyboardEvent,
  addEventListener: g.addEventListener,
  removeEventListener: g.removeEventListener,
  ducterFold: g.ducterFold,
  ducterNative: g.ducterNative,
  ducterBridge: g.ducterBridge,
  innerWidth: g.innerWidth,
  innerHeight: g.innerHeight,
};

const winListeners = new Map<string, Set<Listener>>();
const mem = new Map<string, string>();
let viewportWidth = 390;
let domLayers: MockEl[] = [];
const bodyEl = new MockEl("body");
let activeEl: MockEl | null = bodyEl;

const media = (q: string) => {
  if (q.includes("prefers-reduced-motion")) return true;
  const min = /min-width:\s*(\d+)px/.exec(q);
  const max = /max-width:\s*(\d+)px/.exec(q);
  return min ? viewportWidth >= Number(min[1]) : max ? viewportWidth <= Number(max[1]) : false;
};

const matchesSel = (el: MockEl, sel: string) =>
  sel
    .split(",")
    .map((s) => s.trim())
    .some((part) => part === el.selector);

let A: (typeof import("../src/app.ts"))["A"];
let Store: (typeof import("../src/store.ts"))["Store"];
let backOne: (typeof import("../src/wide.ts"))["backOne"];
let canBack: (typeof import("../src/wide.ts"))["canBack"];
let canGoUpToPartners: (typeof import("../src/wide.ts"))["canGoUpToPartners"];
let layerUp: (typeof import("../src/wide.ts"))["layerUp"];
let resetBackSync: (typeof import("../src/wide.ts"))["resetBackSync"];
let syncBack: (typeof import("../src/wide.ts"))["syncBack"];
let syncBackSoon: (typeof import("../src/wide.ts"))["syncBackSoon"];
/** A is one object for the whole `bun test` process: what setup() changes goes back after the file
 *  (keep.tsx sets A.upInPlace once, at import; door.test.ts reads it). */
const A_KEYS = ["S", "send", "route", "partnersOpen", "railMode", "sheet", "live", "viewer", "fileView", "fileLink", "agentView", "lens", "quoteNote", "quotes", "upInPlace", "closeBenchSheet", "liveInBenchId", "partners"] as const;
let aHad: [string, unknown, boolean][] = [];

beforeAll(async () => {
  g.matchMedia = (q: string) => ({ matches: media(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  g.location = { pathname: "/app", search: "", hash: "", href: "http://127.0.0.1/app" };
  g.history = {
    length: 1,
    state: null,
    pushState: (_: unknown, __: string, h?: string | null) => void ((g.location as { hash: string }).hash = h && h.startsWith("#") ? h : ""),
    replaceState: (_: unknown, __: string, h?: string | null) => void ((g.location as { hash: string }).hash = h && h.startsWith("#") ? h : ""),
  };
  g.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    },
  };
  g.scrollTo = () => {};
  g.addEventListener = (type: string, fn: Listener) => {
    let s = winListeners.get(type);
    if (!s) winListeners.set(type, (s = new Set()));
    s.add(fn);
  };
  g.removeEventListener = (type: string, fn: Listener) => {
    winListeners.get(type)?.delete(fn);
  };
  g.KeyboardEvent = class {
    type: string;
    key: string;
    bubbles: boolean;
    cancelable: boolean;
    defaultPrevented = false;
    stopped = false;
    constructor(type: string, init: { key: string; bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.key = init.key;
      this.bubbles = !!init.bubbles;
      this.cancelable = !!init.cancelable;
    }
    preventDefault() {
      this.defaultPrevented = true;
    }
    stopPropagation() {
      this.stopped = true;
    }
  };
  // Load modules before faking document, matching d573-conventions.test.ts.
  ({ A } = await import("../src/app.ts"));
  ({ Store } = await import("../src/store.ts"));
  const a = A as unknown as Record<string, unknown>;
  aHad = A_KEYS.map((k) => [k, a[k], Object.prototype.hasOwnProperty.call(a, k)]);
  ({ backOne, canBack, canGoUpToPartners, layerUp, resetBackSync, syncBack, syncBackSoon } = await import("../src/wide.ts"));
  g.document = {
    body: bodyEl,
    head: new MockEl("head"),
    createElement: (tag: string) => new MockEl(tag),
    get activeElement() {
      return activeEl;
    },
    querySelectorAll: (sel: string) => domLayers.filter((el) => matchesSel(el, sel)),
    querySelector: (sel: string) => domLayers.find((el) => matchesSel(el, sel)) ?? null,
    addEventListener() {},
    removeEventListener() {},
    visibilityState: "visible",
  };
});

function setup(opts: { width?: number; partners?: number; fold?: "book" | null } = {}) {
  viewportWidth = opts.width ?? 390;
  g.innerWidth = viewportWidth;
  g.innerHeight = 844;
  domLayers = [];
  activeEl = bodyEl;
  winListeners.clear();
  if (opts.fold === "book") g.ducterFold = { axis: "vertical", state: "flat", start: 420, end: 420 };
  else delete g.ducterFold;

  A.S = new Store();
  A.S.welcomed = true;
  A.send = (() => true) as never;
  A.route = { name: "conv" };
  A.partnersOpen = false;
  A.railMode = "";
  A.sheet = null;
  A.live = undefined;
  A.viewer = undefined;
  A.fileView = undefined;
  A.fileLink = undefined;
  A.agentView = undefined;
  A.lens = undefined;
  A.quoteNote = undefined;
  A.quotes = [];
  A.upInPlace = undefined;
  A.closeBenchSheet = undefined;
  A.liveInBenchId = "";
  const count = opts.partners ?? 2;
  A.partners =
    count >= 2
      ? [
          { id: "default", name: "Ducter", needs: 0 },
          { id: "home", name: "Home", needs: 1 },
        ]
      : [{ id: "default", name: "Ducter", needs: 0 }];
  resetBackSync();
}

beforeEach(() => {
  delete g.ducterNative;
  delete g.ducterBridge;
  setup();
});

afterAll(() => {
  delete g.ducterFold;
  setup({ partners: 1 });
  const a = A as unknown as Record<string, unknown>;
  for (const [k, v, own] of aHad) own ? (a[k] = v) : delete a[k];
  mem.clear();
  for (const [k, v] of Object.entries(had)) v === undefined ? delete g[k] : (g[k] = v);
});

describe("Android conversation back navigation", () => {
  test("multi-partner phone Conversation steps up to PartnerList instead of exiting, then exits at PartnerList root", () => {
    setup({ width: 390, partners: 2 });
    expect(canGoUpToPartners()).toBe(true);
    expect(canBack()).toBe(true);

    // First Back in Conversation opens PartnerList (does NOT return false to finish Activity).
    expect(backOne()).toBe(true);
    expect(A.route).toEqual({ name: "conv" });
    expect(A.partnersOpen).toBe(true);

    // Second Back on PartnerList is at root level and yields to Android to exit to launcher.
    expect(canGoUpToPartners()).toBe(false);
    expect(canBack()).toBe(false);
    expect(backOne()).toBe(false);
  });

  test("foldable book split with multiple partners also steps up to PartnerList from Conversation", () => {
    setup({ width: 840, partners: 2, fold: "book" });
    expect(canGoUpToPartners()).toBe(true);
    expect(canBack()).toBe(true);
    expect(backOne()).toBe(true);
    expect(A.partnersOpen).toBe(true);
    expect(canBack()).toBe(false);
    expect(backOne()).toBe(false);
  });

  test("wide non-foldable layout with visible partner rail and single-partner phone Conversation exit at root", () => {
    // Wide layout: PartnerList is already shown beside Conversation.
    setup({ width: 1200, partners: 2, fold: null });
    expect(canGoUpToPartners()).toBe(false);
    expect(canBack()).toBe(false);
    expect(backOne()).toBe(false);

    // Single-partner phone: Conversation is the root level (no PartnerList exists).
    setup({ width: 390, partners: 1, fold: null });
    expect(canGoUpToPartners()).toBe(false);
    expect(canBack()).toBe(false);
    expect(backOne()).toBe(false);
  });

  test("nested in-conversation layers unwind strictly one by one before stepping up to PartnerList", () => {
    setup({ width: 390, partners: 2 });

    // Set up stacked layers: Menu > Mermaid lightbox > Sheet > Quote note > Subject lens > Conversation.
    const menuEl = new MockEl("[role=menu]");
    const mermaidEl = new MockEl(".md-mermaid-lb");
    const closed: string[] = [];

    // Menu handles Escape only on its own element (activeElement stays on body, simulating Android touch).
    menuEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation?.();
        closed.push("menu");
        domLayers = domLayers.filter((x) => x !== menuEl);
      }
    });
    // Mermaid lightbox handles Escape on window.
    g.addEventListener("keydown", ((e: { key?: string }) => {
      if (e.key === "Escape" && domLayers.includes(mermaidEl)) {
        closed.push("mermaid");
        domLayers = domLayers.filter((x) => x !== mermaidEl);
      } else if (e.key === "Escape" && A.sheet) {
        closed.push("sheet");
        A.sheet = null;
      }
    }) as Listener);

    domLayers = [mermaidEl, menuEl];
    A.sheet = { kind: "convfind" };
    A.quotes = [{ id: "q1", seq: 1, from: "partner", part: "hello", note: "" }];
    A.quoteNote = "q1";
    A.lens = { key: "subj1", title: "Subject", thread: [1] };
    activeEl = bodyEl;

    // 1. Menu closes first (even with activeElement on body).
    expect(layerUp()).toBe(true);
    expect(backOne()).toBe(true);
    expect(closed).toEqual(["menu"]);
    expect(domLayers).toEqual([mermaidEl]);
    expect(A.sheet).not.toBeNull();
    expect(A.partnersOpen).toBe(false);

    // 2. Mermaid lightbox closes next.
    expect(backOne()).toBe(true);
    expect(closed).toEqual(["menu", "mermaid"]);
    expect(domLayers).toEqual([]);
    expect(A.sheet).not.toBeNull();

    // 3. Sheet closes next.
    expect(backOne()).toBe(true);
    expect(closed).toEqual(["menu", "mermaid", "sheet"]);
    expect(A.sheet).toBeNull();
    expect(A.quoteNote).toBe("q1");
    expect(A.lens).toBeDefined();

    // 4. Open quote note closes next (preserving quote chips).
    expect(backOne()).toBe(true);
    expect(A.quoteNote).toBeUndefined();
    expect(A.quotes.length).toBe(1);
    expect(A.lens).toBeDefined();

    // 5. Subject lens closes next (D722).
    expect(backOne()).toBe(true);
    expect(A.lens).toBeUndefined();
    expect(A.partnersOpen).toBe(false);

    // 6. Conversation steps up to PartnerList (D513).
    expect(backOne()).toBe(true);
    expect(A.partnersOpen).toBe(true);

    // 7. PartnerList is root: exits to desktop.
    expect(backOne()).toBe(false);
  });

  test("composer @ / mention popup and phone Workbench sheet close before leaving their screen", () => {
    setup({ width: 390, partners: 1 });
    const mentionEl = new MockEl(".mention-pop");
    domLayers = [mentionEl];
    let mentionClosed = false;
    g.addEventListener("keydown", ((e: { key?: string }) => {
      if (e.key === "Escape" && domLayers.includes(mentionEl)) {
        mentionClosed = true;
        domLayers = [];
      }
    }) as Listener);

    expect(layerUp()).toBe(true);
    expect(canBack()).toBe(true);
    expect(backOne()).toBe(true);
    expect(mentionClosed).toBe(true);
    expect(canBack()).toBe(false);

    // Workbench sheet on a phone task (even with embedded LiveView watch) closes before stepping up to Tasks.
    A.route = { name: "task", id: "t1" };
    A.taskFrom = "onhand"; // D1122: opened from Tasks
    A.live = { id: "lv1", watch: true, taskId: "t1", site: "example.com" } as never;
    A.liveInBenchId = "t1";
    let benchClosed = false;
    A.closeBenchSheet = () => {
      benchClosed = true;
      A.closeBenchSheet = undefined;
      A.liveInBenchId = "";
      A.live = undefined;
      return true;
    };
    expect(layerUp()).toBe(false);
    expect(backOne()).toBe(true);
    expect(benchClosed).toBe(true);
    expect(A.route).toEqual({ name: "task", id: "t1" });

    // Next Back goes up from Task -> Tasks -> Conversation.
    expect(backOne()).toBe(true);
    expect(A.route).toEqual({ name: "onhand" });
    expect(backOne()).toBe(true);
    expect(A.route).toEqual({ name: "conv" });
  });

  test("syncBack pushes deduplicated back state only to Android bridge for Predictive Back", () => {
    setup({ width: 390, partners: 2 });
    const sent: unknown[] = [];
    g.ducterNative = { platform: "android", version: "0.1.195" };
    g.ducterBridge = { postMessage: (m: unknown) => (sent.push(m), Promise.resolve(null)) };

    syncBack();
    syncBack(); // duplicate ignored
    expect(sent).toEqual([{ t: "back", can: true }]);

    // Step up to PartnerList root -> tells Android can=false so Predictive Back animates back-to-home.
    expect(backOne()).toBe(true);
    expect(sent).toEqual([
      { t: "back", can: true },
      { t: "back", can: false },
    ]);

    // Opening a menu on PartnerList flips back to can=true; closing flips back to can=false.
    const menuEl = new MockEl("[role=menu]");
    domLayers = [menuEl];
    syncBack();
    expect(sent.at(-1)).toEqual({ t: "back", can: true });
    domLayers = [];
    syncBack();
    expect(sent.at(-1)).toEqual({ t: "back", can: false });

    // iOS bridge should not receive Android Predictive Back messages.
    sent.length = 0;
    resetBackSync();
    g.ducterNative = { platform: "ios", version: "0.1.195" };
    syncBack();
    expect(sent).toEqual([]);
  });

  test("syncBackSoon checks again after the render, so a layer drawn by it is never missed", async () => {
    setup({ width: 390, partners: 1 });
    const sent: unknown[] = [];
    g.ducterNative = { platform: "android", version: "0.1.195" };
    g.ducterBridge = { postMessage: (m: unknown) => (sent.push(m), Promise.resolve(null)) };
    // A change whose layer is not in the DOM yet: the first pass says the root (can=false).
    syncBackSoon();
    syncBackSoon(); // a burst costs one later pass
    expect(sent).toEqual([{ t: "back", can: false }]);
    // The render draws the menu; the later pass sees it.
    domLayers = [new MockEl("[role=menu]")];
    await new Promise((r) => setTimeout(r, 5));
    expect(sent).toEqual([
      { t: "back", can: false },
      { t: "back", can: true },
    ]);
    domLayers = [];
  });

  test("main.tsx phone edgeSwipe allows Conversation -> PartnerList without requiring railMode === hidden", () => {
    const main = readFileSync(join(import.meta.dir, "../src/main.tsx"), "utf8");
    const block = main.slice(main.indexOf("edgeSwipe("), main.indexOf("{ inApp: inApp() }"));
    expect(block).toContain("!layerUp()");
    expect(block).toContain("phoneNow() || !!currentSplit() || A.railMode === \"hidden\"");
  });
});
