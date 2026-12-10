// D847 (D835 slices 3–4): Settings › 账号 / Accounts' three source tiles — 通讯录 / Contacts,
// 笔记 / Notes, 文件夹 / Folders. The server sends one view frame; refresh and adding or removing
// an allowed folder answer with the same frame. Frames only (no DOM).
import { describe, expect, test } from "bun:test";
import { A } from "../src/app.ts";
import { TABLES, strings } from "../src/i18n.ts";
import type { LibraryView } from "@ducter/protocol";

const view: LibraryView = {
  contacts: { sources: [{ id: "conn:c1", title: "Google Contacts", kind: "connection", state: "ok" }], count: 128, refreshedAt: "2026-12-05T01:00:00Z" },
  notes: { sources: [{ id: "folder:/n", title: "Notes", kind: "folder", state: "ok", path: "/n" }], count: 3 },
  folders: { sources: [{ id: "/p", title: "papers", kind: "folder", state: "ok", count: 2, path: "/p" }], count: 2 },
};

describe("the three source tiles", () => {
  test("asking sends the library frame; the server's view lands in the app", () => {
    const sent: unknown[] = [];
    const old = A.send;
    A.send = (f) => sent.push(f);
    A.S.welcomed = true;
    A.askLibrary();
    expect(sent).toEqual([{ t: "library" }]);
    // Spy on changed() itself: the shared listener set is touched by other test files in the same run.
    let changed = 0;
    const oldChanged = A.changed;
    A.changed = (() => void changed++) as typeof A.changed;
    try {
      A.receive({ t: "library", ...view });
    } finally {
      A.changed = oldChanged;
    }
    expect(A.library?.contacts.count).toBe(128);
    expect(A.library?.folders.sources[0]?.path).toBe("/p");
    expect(changed).toBeGreaterThan(0);
    A.send = old;
  });

  test("a refresh and a folder added or removed go as their own frames", () => {
    const sent: unknown[] = [];
    const old = A.send;
    A.send = (f) => sent.push(f);
    A.refreshLibrary("contacts");
    A.setLibraryRoot("notes", "add", "/Users/wei/Notes");
    A.setLibraryRoot("folders", "remove", "/p");
    expect(sent).toEqual([
      { t: "library_refresh", what: "contacts" },
      { t: "library_root", kind: "notes", op: "add", path: "/Users/wei/Notes" },
      { t: "library_root", kind: "folders", op: "remove", path: "/p" },
    ]);
    A.send = old;
  });

  test("a folder's path shows ~ for home and keeps its end whole; the row folds the middle by its own width", async () => {
    const { libPathSplit } = await import("../src/accounts.tsx");
    // Short: one piece, nothing to fold.
    expect(libPathSplit("/Users/wei/Notes", "/Users/wei").join("")).toBe("~/Notes");
    // Settings P3: head and kept end, never a fixed … that the row cuts again at a phone's width.
    const [h, tail] = libPathSplit("/Users/wei/Documents/2026 年的合同和票据/租约/续租/签好的续租合同/扫描件", "/Users/wei");
    expect([h.startsWith("~/Documents"), h.includes("…"), (h + tail).endsWith("扫描件"), tail.length > 0, tail.length <= 14]).toEqual([true, false, true, true, true]);
    const [oh, ot] = libPathSplit("/var/folders/1m/dzk8wjnx6lbd5p6rq2c_q1xc0000gn/T/ducter-demo/library/papers", "/Users/wei");
    expect([oh.startsWith("/var"), ot.endsWith("papers"), [...ot].length <= 14]).toEqual([true, true, true]);
  });

  test("the tiles' words are in both languages, with the same slots", () => {
    const zh = TABLES.zh;
    const en = TABLES.en;
    for (const k of Object.keys(zh).filter((k) => k.startsWith("library."))) {
      expect({ k, en: en[k] }).toEqual({ k, en: en[k]! });
      expect(en[k], k).toBeDefined();
      const slots = (s: string) => (s.match(/%(\[\d+\])?[sd]/g) ?? []).sort();
      expect(slots(en[k]!), k).toEqual(slots(zh[k]!));
    }
    for (const k of ["library.sec", "library.contacts", "library.notes", "library.folders"]) expect(zh[k], k).toBeDefined();
    // Every key the component uses exists in both tables.
    for (const k of ["library.contacts.count", "library.notes.count", "library.folders.count", "library.contacts.refreshed", "library.roots.none", "library.add.path", "library.remove"]) {
      expect({ k, zh: zh[k] !== undefined, en: en[k] !== undefined }).toEqual({ k, zh: true, en: true });
    }
  });

  test("a count of one reads as one, never 1 notes (ios-0178)", () => {
    const en = strings("en");
    expect(en.n("library.notes.count", 1)).toBe("1 note");
    expect(en.n("library.contacts.count", 1)).toBe("1 card");
    expect(en.n("library.folders.count", 1)).toBe("1 file");
    expect(en.n("library.notes.count", 3)).toBe("3 notes");
    expect(strings("zh").n("library.notes.count", 1)).toBe("1 篇笔记");
  });
});