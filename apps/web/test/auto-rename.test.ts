// D-PENDING (design/auto-as-code.md §10): the Keep is called Auto. No shown value in the web's
// Keep, mention, past, conversation or agent-setup tables keeps the old words, except the two
// keep.file.gone keys (brief d owns their rows). The same constrains the Mac's Go tables, and the
// read the person meets is in the render test (full-screen-header.test.tsx).
import { describe, expect, test } from "bun:test";
import { keepWords } from "../src/i18n-keep.ts";
import { mentionWords } from "../src/i18n-mentions.ts";
import { pastWords } from "../src/i18n-past.ts";
import { convWords } from "../src/i18n-conv.ts";
import { agentSetupWords } from "../src/i18n-agentsetup.ts";

const curated = [keepWords, mentionWords, pastWords, convWords, agentSetupWords];

test("the section, tab, group, kicker, stop, receipt and day line say Auto and the new words", () => {
  expect(keepWords.zh["keep.section"]).toBe("Auto");
  expect(keepWords.en["keep.section"]).toBe("Auto");
  expect(keepWords.zh["keep.kicker"]).toBe("%s 的 Auto");
  expect(keepWords.en["keep.kicker"]).toBe("%s's Auto");
  expect(keepWords.zh["keep.life.on"]).toBe("运行中");
  expect(keepWords.en["keep.life.on"]).toBe("On");
  expect(keepWords.zh["keep.stop"]).toBe("结束");
  expect(keepWords.zh["keep.stop.go"]).toBe("结束");
  expect(keepWords.zh["keep.stop.keep"]).toBe("留着");
  expect(keepWords.en["keep.stop"]).toBe("End");
  expect(keepWords.en["keep.stop.go"]).toBe("End");
  expect(keepWords.en["keep.stop.keep"]).toBe("Keep it");
  expect(keepWords.zh["keep.peers.link"]).toBe("Auto");
  expect(keepWords.en["keep.peers.link"]).toBe("Auto");
  expect(keepWords.zh["keep.card.firstEver"]).toContain("「Auto」");
  expect(keepWords.en["keep.card.firstEver"]).toContain("under Auto");
  expect(mentionWords.zh["mention.group.keeps"]).toBe("Auto");
  expect(mentionWords.en["mention.group.keeps"]).toBe("Auto");
  expect(mentionWords.zh["slash.keep"]).toBe("新 Auto");
  expect(mentionWords.en["slash.keep"]).toBe("New Auto");
  expect(mentionWords.zh["slash.keep.chip"]).toBe("新 Auto");
  expect(mentionWords.en["slash.keep.chip"]).toBe("New Auto");
  expect(pastWords.zh["og.tab"]).toBe("Auto");
  expect(pastWords.en["og.tab"]).toBe("Auto");
  expect(pastWords.zh["og.link"]).toBe("Auto %d 个");
  expect(pastWords.en["og.link"]).toBe("Auto %d");
  expect(convWords.zh["day.after.keep"]).toBe("「%s」开始跑了");
  expect(convWords.en["day.after.keep"]).toBe("Started “%s”");
  expect(agentSetupWords.zh["ag.kimi.terms"]).toContain("例行任务或 Auto");
  expect(agentSetupWords.en["ag.kimi.terms"]).toContain("routines or an Auto");
});

test("no value in the five tables keeps 看守 or Looking after / looking after, except keep.file.gone*", () => {
  for (const table of curated) {
    for (const lang of ["zh", "en"] as const) {
      for (const [key, value] of Object.entries(table[lang])) {
        if (/^keep\.file\.gone/.test(key)) continue;
        expect(`${key} = ${value}`).not.toMatch(/看守|Looking after|looking after/);
      }
    }
  }
});