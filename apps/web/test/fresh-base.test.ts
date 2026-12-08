// D-PENDING-MERGEDBASE: more words to a task after its work was merged say one plain line: carrying on
// from the latest base, or its working copy kept as it was. The Mac's fresh_base_test.go checks the same words.
import { expect, test } from "bun:test";
import { noteOf } from "@ducter/protocol/src/transcript.ts";
import { strings } from "../src/i18n.ts";

const started = { freshBase: { branch: "ducter/login-2", was: "ducter/login", base: "main", at: "1a2b3c4", merged: true } };
const kept = (why: string) => ({ freshBase: { kept: why, branch: "ducter/login", base: "main", merged: true } });

test("the line for each outcome, in both languages", () => {
  expect(noteOf("its earlier work was merged; …", started)).toEqual({ say: "fresh_base", name: "main" });
  expect(noteOf("…", kept("uncommitted"))).toEqual({ say: "fresh_base_kept", name: "main" });
  expect(noteOf("…", kept("unpushed"))).toEqual({ say: "fresh_base_kept_unpushed", name: "main" });
  expect(noteOf("…", kept("busy"))).toEqual({ say: "fresh_base_kept_other", name: "main" });
  expect(noteOf("…", kept("other_branch"))).toEqual({ say: "fresh_base_kept_other", name: "main" });
  const zh = strings("zh");
  const en = strings("en");
  expect(zh.t("note.fresh_base", "main")).toBe("之前的改动已经合并了，这次从最新的 main 接着做");
  expect(en.t("note.fresh_base", "main")).toBe("Its earlier work was merged, so this carries on from the latest main");
  expect(zh.t("note.fresh_base_kept")).toBe("之前的改动已经合并了，没提交的改动原样留着，没有重置");
  expect(en.t("note.fresh_base_kept")).toBe("Its earlier work was merged; its uncommitted changes stay as they are, nothing reset");
  for (const k of ["fresh_base_kept_unpushed", "fresh_base_kept_other"]) {
    expect(zh.t(`note.${k}`)).not.toBe(`note.${k}`);
    expect(en.t(`note.${k}`)).not.toBe(`note.${k}`);
  }
});
