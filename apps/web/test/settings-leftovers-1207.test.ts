// D-PENDING-SET9: the leftovers of the settings passes of 2026-12-07 (D859, D870). The picture
// viewer and the pose viewer stand on one paper; the partner says 我们的对话 of its conversation with
// the person; a count is a muted line; 聊天软件 stays one word; a saved name stops at 40 characters,
// one line in its row with the whole name in its tooltip.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TABLES } from "../src/i18n.ts";
import { phraseBreaks } from "../src/phrases.ts";
import { AF_LABEL_MAX } from "../src/autofill.tsx";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

test("the partner's own lines say our conversation, never yours (D501)", () => {
  const ours = ["home.here.conv", "chats.tg.who", "said.chats.off", "chats.fs.who", "chats.fs.who.lark", "chats.dt.who", "chats.wc.who", "peers.off.kept"];
  for (const k of ours) {
    expect(TABLES.zh[k]).not.toContain("你们");
    expect(TABLES.zh[k]).toContain("我们");
  }
  expect(TABLES.en["home.here.conv"]).toBe("Our conversation is here");
  expect(TABLES.en["chats.tg.who"]).toBe("Telegram keeps a copy of our chats.");
  expect(TABLES.en["peers.off.kept"]).toBe("What came and went before stays in our conversation.");
  for (const k of ["chats.fs.who", "chats.dt.who", "chats.wc.who"]) expect(TABLES.en[k]).toContain("our messages go through");
});

test("聊天软件 is never broken in two", () => {
  expect(phraseBreaks("在你常用的聊天软件里也能找我")).not.toContain("聊天​软件");
  expect(phraseBreaks(TABLES.zh["chats.lede"]!)).not.toContain("聊天​软件");
});

test("a saved name stops at 40 characters and is one line in its row", () => {
  expect(AF_LABEL_MAX).toBe(40);
  const af = src("src/autofill.tsx");
  expect(af.match(/<Field id="af-label" label=\{t\("af\.label"\)\} value=\{label\} max=\{AF_LABEL_MAX\}/g)?.length).toBe(2);
  expect(af.match(/<b class="af-name" title=\{x\.label\} dir="auto">/g)?.length).toBe(2);
  expect(src("static/app.css")).toMatch(/\.set-row b\.af-name \{\n  display: block;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;/);
});

test("the picture viewer stands on the theme's paper, as the pose viewer", () => {
  expect(src("static/app.css")).toMatch(/\.viewer \.scrim \{[^}]*background: var\(--viewer-scrim\);/);
});
