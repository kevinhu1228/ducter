// D-PENDING-SCRIM: on a phone nothing a person reads passes under the status bar's clock. The top
// safe area is a frame's or a bar's, on its paper, never a scroller's padding; a whole-screen sheet's
// list fades out over its own top padding under the status bar; and every top inset reads
// `--safe-top` (the iPhone's env(), Android's own value), never env(safe-area-inset-top) directly.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

/** The declarations of every rule whose selector matches exactly, in source order. */
function rules(selector: string): string[] {
  const out: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    const sels = m[1].replace(/\/\*[\s\S]*?\*\//g, "").split(",").map((s) => s.trim());
    if (sels.includes(selector)) out.push(m[2]);
  }
  return out;
}

describe("the status bar's band on a phone", () => {
  test("only :root reads env(safe-area-inset-top); everything else reads --safe-top", () => {
    const uses = css.split("\n").filter((l) => l.includes("env(safe-area-inset-top"));
    expect(uses.map((l) => l.trim())).toEqual(["--safe-top: env(safe-area-inset-top, 0px);"]);
  });

  test("a whole-screen sheet keeps the safe area on its frame, not on its scroller", () => {
    for (const frame of [".sheet-frame.settings-sheet", ".sheet-frame.conv-find-sheet"]) {
      expect(rules(frame).some((d) => /padding-top:\s*var\(--safe-top\)/.test(d))).toBe(true);
      for (const scroller of [`${frame} > .sheet`, `${frame} .sheet`]) {
        for (const d of rules(scroller)) expect(d).not.toContain("--safe-top");
      }
    }
  });

  test("its list fades out over its own top padding, under the status bar", () => {
    for (const scroller of [".sheet-frame.settings-sheet > .sheet", ".sheet-frame.conv-find-sheet > .sheet"]) {
      const d = rules(scroller).join(";");
      expect(d).toContain("mask-image: linear-gradient(to bottom, transparent, #000 var(--s3))");
      expect(d).toContain("-webkit-mask-image: linear-gradient(to bottom, transparent, #000 var(--s3))");
    }
    // The fade is no wider than the padding it covers, so nothing at rest is faded.
    const pad = rules(".sheet-frame.settings-sheet > .sheet").join(";");
    expect(pad).toMatch(/padding-top:\s*12px/);
    expect(rules(".sheet-frame.conv-find-sheet .sheet").join(";")).toMatch(/padding-top:\s*14px/);
  });
});
