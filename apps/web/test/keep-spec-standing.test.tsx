// D831 (design/auto-as-code.md §5.5): a bound Auto's page says how it stands
// against its file, in the design's own words, under 规则写在 / Rules live in:
// a PR is the shared link, named fields are each their own element, and
// nothing shows when it runs as written. A bound Auto's rules open, save and
// undo again (brief b), with the receipt under the card. Drawn by the real
// view (Preact into a small DOM, the harness of mem-talk).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { ClientFrame, KeepPage, ServerFrame } from "@ducter/protocol";
import { KEEP_SPEC_FIELD_WORDS } from "@ducter/protocol";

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
let Store: Awaited<typeof import("../src/store.ts")>["Store"];
let strings: Awaited<typeof import("../src/i18n.ts")>["strings"];
let keep: typeof import("../src/keep.tsx");
let render: typeof import("preact").render;
let h: typeof import("preact").h;
const before = { S: undefined as unknown, L: undefined as unknown, send: undefined as unknown, route: undefined as unknown, onRepaint: undefined as unknown };

beforeAll(async () => {
  ({ A } = await import("../src/app.ts"));
  ({ Store } = await import("../src/store.ts"));
  ({ strings } = await import("../src/i18n.ts"));
  keep = await import("../src/keep.tsx");
  ({ render, h } = await import("preact"));
  Object.assign(before, { S: A.S, L: A.L, send: A.send, route: A.route, onRepaint: A.onRepaint });
});

afterAll(() => {
  A.S = before.S as never;
  A.L = before.L as never;
  A.send = before.send as never;
  A.route = before.route as never;
  A.onRepaint = before.onRepaint as never;
  g.document = had.document;
  g.matchMedia = had.matchMedia;
  g.requestAnimationFrame = had.requestAnimationFrame;
  g.addEventListener = had.addEventListener;
  g.removeEventListener = had.removeEventListener;
  g.location = had.location;
  g.history = had.history;
  g.localStorage = had.localStorage;
});

const NOW = "2026-12-04T09:00:00Z";
const REPO = "nowledge-co/mem";
const PATH = "auto/pr-babysitter.md";
const SHA = "4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c";

function page(st?: import("@ducter/protocol").AutoStanding, editable: string[] = []): KeepPage {
  return {
    id: "kp_spec",
    title: "Nowledge Mem PR Babysitter",
    life: "on",
    run: "perItem",
    wakes: [{ kind: "arrives" }],
    items: [],
    taskIds: [],
    asks: 0,
    week: 0,
    decisions: [],
    said: "每个交给你的 PR，修 CI 和评审，跟到能合并；不要自己合。",
    since: NOW,
    rounds: [],
    editable,
    noEnd: true,
    cap: 10,
    spec: { repo: REPO, path: PATH, commit: "9f3c2a1", url: `https://github.com/${REPO}/blob/9f3c2a1/${PATH}`, ...(st ? { standing: st } : {}) },
  } as never as KeepPage;
}

const sent: ClientFrame[] = [];

async function draw(k: KeepPage, lang: "zh" | "en" = "zh") {
  A.S = new Store();
  A.L = strings(lang);
  sent.length = 0;
  A.send = ((f: ClientFrame) => (sent.push(f), true)) as never;
  A.route = { name: "onhand", full: true };
  A.S.onHand = { tasks: [], counts: { needs_you: 0, working: 0, waiting: 0, done_today: 0 }, waiters: [], keeps: [k] } as never;
  keep.K.open = k.id;
  keep.K.pages.set(k.id, k);
  keep.K.edit = { field: "", draft: {}, busy: false, error: "" };
  keep.K.done = undefined;
  keep.K.words = { open: false, draft: "", phase: "" };
  keep.K.sig = "";
  const root = new El("div");
  const redraw = () => render(h(keep.KeepPageView, { room: "full" }), root as never);
  redraw();
  await new Promise((r) => setTimeout(r, 10));
  return { root, redraw, done: () => render(null, root as never) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const noteOf = (root: El) => root.all().find((e) => (e.attrs.class ?? "").split(" ").includes("er-note"));
const buttonIn = (root: El, label: string) => root.all().find((e) => e.localName === "button" && e.textContent.includes(label));

/** A sentence's one %s split around what fills it, from the tables, not the view. */
function around(s: string, ...inner: string[]): string[] {
  const i = s.indexOf("%s");
  if (i < 0) return [s];
  return [...(i > 0 ? [s.slice(0, i)] : []), ...inner, ...(s.slice(i + 2) ? [s.slice(i + 2)] : [])];
}

function want(st: NonNullable<KeepPage["spec"]>["standing"]): string[] {
  const L = A.L;
  const pr = ["PR #12"];
  switch (st!.kind) {
    case "asWritten":
      return [L.t("keep.file.st.asWritten")];
    case "changedHere":
      return st!.pr ? around(L.t("keep.file.st.changedHere"), ...pr) : [L.t("keep.file.st.changedHereNoPr")];
    case "keptAfterClose":
      return around(L.t("keep.file.st.keptAfterClose"), ...pr);
    case "foreign":
      return around(L.t("keep.file.st.foreign"), ...pr);
    case "fileNewer":
      if (st!.waits === "go") return [L.t("keep.file.st.fileNewer.go")];
      if (st!.waits === "look") return [L.t("keep.file.st.fileNewer.look")];
      return around(L.t("keep.file.st.fileNewer.notNow"), "4be0c1d");
    case "bothChanged":
      return [L.t("keep.file.st.bothChanged").split("%s")[0]!, KEEP_SPEC_FIELD_WORDS[L.lang]["a-day"], L.t("keep.file.st.sep"), KEEP_SPEC_FIELD_WORDS[L.lang]["every"]];
    case "unreadable":
      return [L.t("keep.file.st.unreadable", "7", "4be0c1d")];
    case "paused":
      if (st!.why === "fileDeleted") return around(L.t("keep.file.st.paused.fileDeleted"), "c71d0e5");
      if (st!.why === "repoUnread") return [L.t("keep.file.st.paused.repoUnread")];
      return [L.t("keep.file.st.paused.renamedHome")];
    case "moving":
      return around(L.t("keep.file.st.moving"), st!.to);
  }
  return [];
}

const cases: { name: string; st: import("@ducter/protocol").AutoStanding | undefined }[] = [
  { name: "asWritten", st: { kind: "asWritten" } },
  { name: "changedHere", st: { kind: "changedHere", pr: 12, fields: ["a-day"] } },
  { name: "changedHereNoPr", st: { kind: "changedHere", fields: ["a-day"] } },
  { name: "keptAfterClose", st: { kind: "keptAfterClose", pr: 12, fields: ["speaks"] } },
  { name: "foreign", st: { kind: "foreign", pr: 12 } },
  { name: "fileNewerLook", st: { kind: "fileNewer", waits: "look", commit: SHA } },
  { name: "fileNewerGo", st: { kind: "fileNewer", waits: "go", commit: SHA } },
  { name: "fileNewerNotNow", st: { kind: "fileNewer", waits: "notNow", commit: SHA } },
  { name: "bothChanged", st: { kind: "bothChanged", fields: ["a-day", "every"] } },
  { name: "unreadable", st: { kind: "unreadable", commit: SHA, line: 7, error: "bad when" } },
  { name: "pausedFileDeleted", st: { kind: "paused", why: "fileDeleted", commit: "c71d0e5f2a3b4c5d6e7f8091a2b3c4d5e6f70812" } },
  { name: "pausedRepoUnread", st: { kind: "paused", why: "repoUnread" } },
  { name: "pausedRenamedHome", st: { kind: "paused", why: "renamedHome" } },
  { name: "moving", st: { kind: "moving", to: "wey-gu/hel" } },
];

describe("D831: the Auto page says how it stands against its file", () => {
  for (const lang of ["zh", "en"] as const) {
    for (const c of cases) {
      test(`${lang}/${c.name}: the line under 规则写在, in the design's words`, async () => {
        const { root, done } = await draw(page(c.st as never), lang);
        const note = noteOf(root);
        expect(note).toBeDefined();
        const words = want(c.st as never);
        expect(note!.textContent).toBe(words.join(""));
        // No " · " joins: every field is its own element.
        expect(note!.textContent).not.toContain(" · ");
        if (c.st!.kind === "bothChanged") {
          expect(note!.all().filter((e) => e.localName === "span" && words.includes(e.textContent))).toHaveLength(4);
        }
        if ((c.st as { pr?: number }).pr === 12) {
          const a = note!.all().find((e) => e.localName === "a");
          expect(a?.attrs.href).toBe(`https://github.com/${REPO}/pull/12`);
          expect(a?.textContent).toBe("PR #12");
          expect(note!.textContent).not.toContain("https://github.com/");
        }
        done();
      });
    }
  }

  test("the words are the design's, not a code: no pause of the person's is blamed on the file", async () => {
    const { root, done } = await draw(page({ kind: "paused", why: "person" } as never), "zh");
    expect(noteOf(root)).toBeUndefined();
    done();
  });
});

describe("D831 (§5.5, brief b): a bound Auto's rules change in place again", () => {
  test("the cap row opens its editor, saves through keep_change, and its receipt undoes", async () => {
    const { root, redraw, done } = await draw(page({ kind: "asWritten" } as never, ["cap", "speaks", "until", "every"]));
    // Every rule row opens its own editor (brief b turned them back on).
    const capRow = root.all().find((e) => e.localName === "button" && (e.attrs.class ?? "").includes("edit-row") && e.textContent.includes("限制"));
    for (const [label, field] of [["什么时候做", "every"], ["做到什么时候", "until"], ["什么时候告诉你", "speaks"], ["限制", "cap"]] as const) {
      const row = root.all().find((e) => e.localName === "button" && (e.attrs.class ?? "").includes("edit-row") && e.textContent.includes(label));
      expect(row).toBeDefined();
      row!.dispatchEvent({ type: "Click" });
      await tick();
      expect(keep.K.edit.field).toBe(field);
      redraw();
      await tick();
      buttonIn(root, "取消")!.dispatchEvent({ type: "Click" });
      await tick();
      expect(keep.K.edit.field).toBe("");
    }
    capRow!.dispatchEvent({ type: "Click" });
    await tick();
    expect(keep.K.edit.field).toBe("cap");
    redraw();
    await tick();
    expect(root.textContent).toContain("保存");
    keep.K.edit.draft.cap = "5";
    buttonIn(root, "保存")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(sent).toContainEqual({ t: "keep_change", id: "kp_spec", change: { cap: 5 } });
    // The home answers: the receipt under the card says the change and offers 撤销.
    keep.onKeepEdit({ t: "keep_changed", id: "kp_spec", ok: true, edits: [{ field: "cap", from: "10", to: "5" }], undo: { cap: 10 } } as never);
    redraw();
    await tick();
    const receipt = keep.editSentence("you", { field: "cap", from: "10", to: "5" });
    expect(root.textContent).toContain(receipt);
    buttonIn(root, "撤销")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(sent).toContainEqual({ t: "keep_change", id: "kp_spec", change: { cap: 10 }, undo: true });
    keep.onKeepEdit({ t: "keep_changed", id: "kp_spec", ok: true, undone: true } as never);
    redraw();
    await tick();
    expect(root.textContent).toContain(A.L.t("keep.edit.undone"));
    done();
  });
});
