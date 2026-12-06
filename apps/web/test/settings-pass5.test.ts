// Settings pass 5 (2026-12-05): 伙伴 / Partner, 密码和卡 / Passwords & cards, 待办来源 / To-do sources and
// 导入 / Import, shot at 390 and 1000, zh and en, light and dark (apps/web/shot-settings-pass5.ts,
// .shots/settings-pass5/). Each test is one finding of its critique, read from the words, the source
// and the real app.css; the Mac's settings_pass5_test.go holds the same rules.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const mac = (f: string) => readFileSync(join(import.meta.dir, "../../desktop/internal/i18n", f), "utf8");
const zh = strings("zh");
const en = strings("en");

describe("Partner", () => {
  test("with no AI agent yet, what adding one does is said once, in the thinks card", () => {
    expect(zh.t("loadout.brain.none.line")).toBe("在下面登录一个，或者贴一个 API 密钥，我就能想事情、做事了。");
    expect(en.t("loadout.brain.none.line")).toBe("Sign one in below or paste an API key, and I can think and do tasks.");
    const add = src("partner-story.tsx").slice(src("partner-story.tsx").indexOf("export function AddSection("));
    expect(add.slice(0, 2000)).toContain('{!noBrain() && <p class="g-note">{note}</p>}');
  });
  test("the tasks card's title is a title: no full stop before its chevron", () => {
    for (const L of [zh, en]) {
      expect(L.t("loadout.tasks.how")).not.toMatch(/[。.]$/);
      expect(L.t("loadout.tasks.only", "Codex")).not.toMatch(/[。.]$/);
    }
    expect(mac("loadout.go")).toContain('"每个任务我挑最合适、额度最够的那个"');
  });
});

describe("Passwords & cards", () => {
  test("Exit passwords: the add row says what it is for, not again where it is kept", () => {
    expect(zh.t("af.proxy.why")).toBe("代理问用户名和密码时，我替浏览器填上。");
    expect(zh.t("af.proxy.why")).not.toContain("存在这里");
    expect(en.t("af.proxy.why")).not.toContain("lives here");
    expect(mac("autofill.go")).toContain(`"${zh.t("af.proxy.why")}"`);
  });
  test("the details row's other facts say kept once, as the Mac's (the note already says only for forms)", () => {
    expect(zh.t("af.d.also", "住址")).toBe("还存着住址。");
    expect(en.t("af.d.also", "address")).toBe("Also kept: address.");
    expect(mac("autofill.go")).toContain('"还存着%s。"');
  });
});

describe("To-do sources", () => {
  test("nothing added: the note says what adding one does, not the head again", () => {
    expect(zh.t("todos.empty")).toBe("加上一个，那里的待办就会出现在「任务」里。");
    expect(en.t("todos.empty")).toBe("Add one, and its to-dos show up in Tasks.");
    expect(mac("todos.go")).toContain(`"${zh.t("todos.empty")}"`);
  });
  test("the pane-wide line sits on the lede's text edge, as Passwords & cards' and Import's", () => {
    expect(src("todos.tsx")).toContain('<p class="small lede-note todo-own">');
  });
  test("the vault add row says what it adds", () => {
    expect(src("todos.tsx")).toContain('help={t("todos.add.path.help")}');
    expect(zh.t("todos.add.path.help")).toBe("库里没勾掉的待办，按文件夹加上");
    expect(mac("todos.go")).toContain(`"${en.t("todos.add.path.help")}"`);
  });
  test("the count stands at the head's right end, as on the Mac, never a row of its own", () => {
    const card = src("todos.tsx").slice(src("todos.tsx").indexOf("function SourceCard("));
    const head = card.slice(card.indexOf('<div class="chat-head">'), card.indexOf("</div>"));
    expect(head).toContain("<CountLink v={v} />");
    expect(card.match(/<CountLink v=\{v\} \/>/g)?.length).toBe(1);
    expect(css).toMatch(/\.chat-head \.todo-count-link \{[^}]*flex: none;[^}]*margin-right: -4px;[^}]*min-height: 44px;/);
  });
});

describe("Import", () => {
  test("the empty card's title is the value, not the head's words again", () => {
    expect(zh.t("imports.empty.what")).toBe("把以前的对话带进来");
    expect(en.t("imports.empty.what")).toBe("Bring your past conversations in");
  });
  test("the foot line asks, and never names repositories beside a marketplace link", () => {
    expect(zh.t("imports.more.plugins")).toBe("还有别的 app 要带进来？");
    expect(en.t("imports.more.plugins")).toBe("Another app to bring in?");
    expect(mac("plugins.go")).toContain('"还有别的 app 要带进来？"');
  });
  test("importers none can be chosen: no promise about choosing; where it reads only once something was read", () => {
    expect(src("imports.tsx")).toContain("{(f.available ?? []).some(importerCanInstall) && <p class=\"g-note\">{t(\"imports.avail.note\")}</p>}");
    expect(src("imports.tsx")).toContain("{f.sources.length > 0 && <p class=\"small lede-note import-where\">");
  });
});
