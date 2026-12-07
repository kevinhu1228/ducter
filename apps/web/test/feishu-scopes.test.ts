// D-PENDING-FSCOPES: Feishu / Lark's step 2 is one Copy of the JSON the console's
// 批量导入/导出权限 / Batch import/export scopes takes (research/235 §5), groups only when chosen,
// with the names behind 看看内容 / View; no scope chips. The linked line says groups too.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TABLES } from "../src/i18n.ts";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

test("the copied JSON is the console's documented shape, the same text as the Mac's", async () => {
  const { feishuScopesJSON } = await import("../src/channels.tsx");
  // The same literal as TestFeishuScopesJSON in apps/desktop/internal/views/feishu_group_test.go.
  expect(feishuScopesJSON(false)).toBe('{\n  "scopes": {\n    "tenant": [\n      "im:message.p2p_msg:readonly",\n      "im:message:send_as_bot",\n      "im:message:update"\n    ],\n    "user": []\n  }\n}');
  const g = JSON.parse(feishuScopesJSON(true));
  expect(g.scopes.tenant).toEqual(["im:message.p2p_msg:readonly", "im:message:send_as_bot", "im:message:update", "im:message.group_msg", "im:message:readonly", "im:chat:readonly", "contact:user.employee_id:readonly"]);
  expect(g.scopes.user).toEqual([]);
});

test("step 2 is a choice, a Copy and a quiet View, never seven chips", () => {
  const ch = src("src/channels.tsx");
  const step2 = ch.slice(ch.indexOf('<Step n={2} text={t("chats.fs.step2")}>'), ch.indexOf('<Step n={3} text={t("chats.fs.step3")}>'));
  expect(step2).toContain('label={t("chats.fs.use")}');
  expect(step2).toContain('t(copied ? "chats.sl.copied" : "chats.fs.copy")');
  expect(step2).toContain('{view && <pre class="chats-manifest whole">{scopes}</pre>}');
  expect(step2).not.toContain("chat-chip");
  expect(step2).toContain('{groups && <small class="chat-have">{t("chats.fs.group.admin")}</small>}');
});

test("the words, zh and en together", () => {
  for (const lang of ["zh", "en"] as const) {
    for (const k of ["chats.fs.step2", "chats.fs.use", "chats.fs.use.dm", "chats.fs.use.groups", "chats.fs.copy", "chats.fs.group.admin", "chats.fs.linked.goes"]) expect(TABLES[lang][k]).toBeTruthy();
    expect(TABLES[lang]["chats.fs.step2.group"]).toBeUndefined();
  }
  expect(TABLES.zh["chats.fs.step2"]).toContain("批量导入/导出权限");
  expect(TABLES.en["chats.fs.step2"]).toContain("Batch import/export scopes");
  // The linked line says groups too, and that the group reads the answer (D884).
  expect(TABLES.zh["chats.fs.linked.goes"]).toContain("群");
  expect(TABLES.en["chats.fs.linked.goes"]).toContain("group");
  expect(src("src/channels.tsx")).toContain('v.kind === "feishu" ? t("chats.fs.linked.goes")');
});
