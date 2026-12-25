// D356: a link in a task's or the partner's words to a file on the home (a server) or a worker.
// Before, the web drew `[name](/root/…)` as its raw text and the Mac's click did nothing. Now the
// link is a link, a tap asks the home for the file (file_open), and the viewer opens on the copy
// the home keeps; when it can't, the sheet says why in one line. The Mac's words are the same
// (apps/desktop/internal/views/filelink_test.go).
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileLinkName, fileLinkPath, type ClientFrame, type MediaRef } from "@ducter/protocol";
import { markdown } from "../src/markdown.ts";
import { fileWords } from "../src/i18n-fileview.ts";

const PATH = "/root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md";
const REF: MediaRef = { id: "a".repeat(64), type: "text/markdown", bytes: 42, name: "review-10419-restart-round59.md", k: "k1.sig", from: { taskId: "swj3zc4w" } };

describe("which links name a file", () => {
  test("a path, a file: URL and ~/ do; a web address, a heading or a bare name don't", () => {
    expect(fileLinkPath(PATH)).toBe(PATH);
    expect(fileLinkPath(`file://${PATH}`)).toBe(PATH);
    expect(fileLinkPath("file:///tmp/a%20b.md#L3")).toBe("/tmp/a b.md");
    expect(fileLinkPath("~/notes/x.md")).toBe("~/notes/x.md");
    // D684 (#270): a Windows worker's file path and link are files too.
    expect(fileLinkPath("C:\\Users\\u\\report.md")).toBe("C:\\Users\\u\\report.md");
    expect(fileLinkPath("file:///C:/Users/u/my%20report.md")).toBe("C:/Users/u/my report.md");
    expect(fileLinkPath("~\\notes\\x.md")).toBe("~\\notes\\x.md");
    expect(fileLinkName("C:\\Users\\u\\report.md")).toBe("report.md");
    for (const no of ["https://example.com/a.md", "mailto:a@b.c", "#install", "review.md", "//cdn.example.com/x.js", "/", ""]) expect(fileLinkPath(no)).toBeUndefined();
    expect(fileLinkName(PATH)).toBe("review-10419-restart-round59.md");
  });

  test("the partner's words draw it as a link the viewer takes, never an address for the browser", () => {
    const html = markdown(`已完成 [review-10419-restart-round59.md](${PATH})。`);
    expect(html).toContain(`<a href="#" class="file-link" data-path="${PATH}" title="${PATH}">review-10419-restart-round59.md</a>`);
    expect(html).not.toContain("](");
    expect(html).not.toContain('target="_blank" rel="noopener noreferrer">review');
    // A web link is as it was; a relative name stays words here (D1136: a task's own words open it).
    expect(markdown("[docs](https://ducter.ai/docs)")).toContain('href="https://ducter.ai/docs" target="_blank"');
    expect(markdown("[x](notes.md)")).toBe("<p>x (notes.md)</p>");
    // Nothing in a path becomes markup.
    expect(markdown('[x](/tmp/"><img src=x>.md)')).not.toContain("<img");
  });

  test("a Windows worker's link shapes draw as file links too (#283)", () => {
    expect(markdown("[a](C:/Users/u/x.md)")).toContain('<a href="#" class="file-link" data-path="C:/Users/u/x.md" title="C:/Users/u/x.md">a</a>');
    expect(markdown("[b](C:\\Users\\u\\x.md)")).toContain('<a href="#" class="file-link" data-path="C:\\Users\\u\\x.md" title="C:\\Users\\u\\x.md">b</a>');
    expect(markdown("[c](~\\notes\\x.md)")).toContain('<a href="#" class="file-link" data-path="~\\notes\\x.md" title="~\\notes\\x.md">c</a>');
    expect(markdown("[d](file:///C:/Users/u/x.md)")).toContain('data-path="C:/Users/u/x.md"');
    // The same non-links as before: a drive letter alone is still words.
    expect(markdown("[e](C:not-a-path)")).toBe("<p>e (C:not-a-path)</p>");
  });
});

describe("a tap opens the viewer through the home", () => {
  const sent: ClientFrame[] = [];
  let A: typeof import("../src/app.ts").A;
  afterEach(() => {
    A.fileLink = undefined;
    A.fileView = undefined;
    sent.length = 0;
  });
  const boot = async () => {
    A = (await import("../src/app.ts")).A;
    A.send = (f: ClientFrame) => void sent.push(f);
    A.changed = () => {};
    return { fv: await import("../src/fileview.tsx"), app: await import("../src/filelink-ask.ts") };
  };

  test("the click asks the home, Opening… shows, and the file the home keeps opens in the viewer", async () => {
    const { fv, app } = await boot();
    A.route = { name: "task", id: "swj3zc4w" };
    let prevented = false;
    const link = { dataset: { path: PATH } };
    fv.onFileLinkClick({ target: { closest: (s: string) => (s === "a[data-path]" ? link : null) } as unknown as EventTarget, defaultPrevented: false, preventDefault: () => void (prevented = true) });
    expect(prevented).toBe(true);
    const ask = sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>;
    expect(ask).toMatchObject({ t: "file_open", path: PATH, taskId: "swj3zc4w" });
    expect(A.fileLink).toMatchObject({ path: PATH, taskId: "swj3zc4w" });
    expect(A.fileLink?.error).toBeUndefined();
    app.onFileOpenFrame({ id: ask.id, ok: true, file: REF });
    await Bun.sleep(0);
    expect(A.fileLink).toBeUndefined();
    expect(A.fileView?.ref).toEqual(REF);
  });

  test("when it can't, the sheet keeps its one line why; Retry asks again", async () => {
    const { fv, app } = await boot();
    A.route = { name: "conv" };
    fv.openFileLink(PATH);
    const ask = sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>;
    expect(ask.taskId).toBeUndefined();
    app.onFileOpenFrame({ id: ask.id, ok: false, error: "missing" });
    await Bun.sleep(0);
    expect(A.fileView).toBeUndefined();
    expect(A.fileLink).toMatchObject({ path: PATH, error: "missing" });
    // A late answer to an ask that was replaced never opens the old file.
    fv.openFileLink(PATH);
    const again = sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>;
    app.onFileOpenFrame({ id: ask.id, ok: true, file: REF });
    await Bun.sleep(0);
    expect(A.fileView).toBeUndefined();
    app.onFileOpenFrame({ id: again.id, ok: true, file: REF });
    await Bun.sleep(0);
    expect(A.fileView?.ref.id).toBe(REF.id);
  });

  test("D1093: a small file's bytes come with the answer, and a second tap shows the last copy at once", async () => {
    const { fv, app } = await boot();
    const fresh = await import("../src/media-fresh.ts");
    const path = "/root/.ducter/scratch/swj3zc4w/notes-d1093.md";
    const words = "# Notes\n\nRound 60: passed.\n";
    const ref: MediaRef = { ...REF, id: "b".repeat(64), bytes: words.length, name: "notes-d1093.md" };
    A.route = { name: "task", id: "swj3zc4w" };
    fv.openFileLink(path, "swj3zc4w");
    const ask = sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>;
    app.onFileOpenFrame({ id: ask.id, ok: true, file: ref, inline: Buffer.from(words).toString("base64") });
    await Bun.sleep(0);
    expect(A.fileView?.ref.id).toBe(ref.id);
    // The viewer reads the bytes that came along, never the network.
    expect(await (await fresh.mediaFetch(ref)).text()).toBe(words);

    // Closed and tapped again: the last copy shows at once, and the home is asked again behind it.
    A.fileView = undefined;
    const before = sent.length;
    fv.openFileLink(path, "swj3zc4w");
    expect(A.fileLink).toBeUndefined();
    expect(A.fileView?.ref.id).toBe(ref.id);
    const again = sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>;
    expect(sent.length).toBe(before + 1);
    // The file changed on its computer: the newer copy replaces the shown one.
    const newer: MediaRef = { ...ref, id: "c".repeat(64) };
    app.onFileOpenFrame({ id: again.id, ok: true, file: newer });
    await Bun.sleep(0);
    expect(A.fileView?.ref.id).toBe(newer.id);
    // A failed ask behind a shown copy leaves it shown.
    fv.openFileLink(path, "swj3zc4w");
    const third = sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>;
    app.onFileOpenFrame({ id: third.id, ok: false, error: "offline" });
    await Bun.sleep(0);
    expect(A.fileView?.ref.id).toBe(newer.id);
    expect(A.fileLink).toBeUndefined();
    // Gone from its computer: said, never the old copy as if it were still there.
    fv.openFileLink(path, "swj3zc4w");
    app.onFileOpenFrame({ id: (sent.at(-1) as Extract<ClientFrame, { t: "file_open" }>).id, ok: false, error: "missing" });
    await Bun.sleep(0);
    expect(A.fileView).toBeUndefined();
    expect(A.fileLink).toMatchObject({ path, error: "missing" });
  });

  test("every reason has its line in both languages, the same as the Mac's", () => {
    const mac = readFileSync(join(import.meta.dir, "../../desktop/internal/i18n/fileview.go"), "utf8");
    for (const why of ["missing", "outside", "too_big", "offline", "unsupported"]) {
      for (const lang of ["zh", "en"] as const) {
        const said = fileWords[lang][`file.link.${why}`];
        expect(said).toBeTruthy();
        expect(mac).toContain(`"${said}"`);
      }
    }
  });
});
