// Settings pass 4 (2026-12-05): 聊天软件 / Chat apps, 通知 / Notifications and 账号 / Accounts, shot at 390
// and 1180, zh and en, light and dark (apps/web/shot-settings-pass4.ts, .shots/settings-pass4/). Each
// test is one finding of its critique, read from the words, the source and the real app.css.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";
import { A } from "../src/app.ts";
import { andList } from "../src/settings-home.tsx";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const zh = strings("zh");
const en = strings("en");

describe("Chat apps", () => {
  test("the head names the apps as a sentence does, never a comma list", () => {
    A.L = strings("en");
    expect(andList(["Telegram"])).toBe("Telegram");
    expect(andList(["Telegram", "WeChat"])).toBe("Telegram and WeChat");
    expect(andList(["Telegram", "Slack", "WeChat"])).toBe("Telegram, Slack and WeChat");
    A.L = strings("zh");
    expect(andList(["Telegram", "微信"])).toBe("Telegram 和微信");
    expect(andList(["Telegram", "Slack", "微信"])).toBe("Telegram、Slack 和微信");
  });
  test("one more step is said once: the head says the step is left, the row says which", () => {
    expect(zh.t("chats.state.unlinked")).toBe("还差一步");
    expect(en.t("chats.state.unlinked")).toBe("One more step");
    expect(zh.t("chats.link.title")).toBe("连上你的账号");
  });
  test("steps opened by Set up fold back with Not now; a refused key keeps them open", () => {
    expect(zh.t("chats.later")).toBe("以后再说");
    expect(en.t("chats.later")).toBe("Not now");
    expect(src("channels.tsx")).toContain('label={t("chats.later")}');
    expect(src("channels.tsx")).toContain("delete S.open[kind], delete S.bad[kind]");
  });
  test("an app that stopped working can be let go, and Telegram asks only for the new key", () => {
    expect(src("channels.tsx")).toContain('v.state === "cant_connect" ? (');
    expect(src("channels.tsx")).toContain("after={connectBtn}");
    expect(zh.t("chats.tg.again")).toContain("/mybots");
    expect(en.t("chats.cant.key", "Telegram")).toBe("Telegram no longer takes this key. Paste a new one below.");
  });
  test("with nothing connected the resting group has no 'also', even while one app is being set up", () => {
    expect(src("channels.tsx")).toContain('apps.some((v) => v.state !== "off") ? "chats.more" : "chats.more.first"');
  });
  test("on a phone a card's last line stands on one edge with its neighbours'", () => {
    expect(css).toContain(".chat-app:not(:has(> .chat-row.tiled)) > .chat-foot");
    // A setup's last line with no note keeps 以后再说 and 连上 on one line at 390.
    expect(css).toContain(".chat-foot > .grow:empty { flex: 1 1 0; min-width: 0; }");
  });
});

describe("Notifications", () => {
  test("quiet hours' two time pills share one line", () => {
    expect(css).toContain(".quiet-range .pick { padding: 0; }");
  });
});

describe("Accounts", () => {
  test("the trust promise is said once, by the head; the group's note says only what it reads", () => {
    expect(zh.t("acct.lede")).toBe("邮件、日历和 GitHub，我都能帮你看。");
    expect(en.t("acct.lede")).toBe("Mail, calendar and GitHub: I can read them for you.");
    expect(zh.t("acct.lede")).not.toContain("先问你");
  });
  test("the partner offers calls in its own voice", () => {
    expect(zh.t("call.offer.lede").startsWith("让我替你打电话")).toBe(true);
    expect(en.t("call.offer.lede").startsWith("Let me make calls")).toBe(true);
  });
  test("a source it can't reach offers no new account there", () => {
    expect(src("accounts.tsx")).toContain('(c.source === "oo" || c.source === "oomol") && !down(c) && <AddRow');
  });
});
