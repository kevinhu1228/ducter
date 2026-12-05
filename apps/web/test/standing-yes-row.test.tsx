// D-PENDING-NC2 (D846 phase 2): 你的规矩以内的同事请求，直接替你办 / Handle colleagues' requests your rules cover.
// The row is Settings' own switch for autos.standingYes; turning it on or off keeps autos.examples.
import { describe, expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";

type V = { type: unknown; props: Record<string, unknown> & { children?: unknown } } | string | number | null | undefined | boolean | V[];
const find = (v: V, ok: (x: { type: unknown; props: Record<string, unknown> }) => boolean): { type: unknown; props: Record<string, unknown> } | undefined => {
  if (Array.isArray(v)) {
    for (const x of v) {
      const f = find(x, ok);
      if (f) return f;
    }
    return undefined;
  }
  if (!v || typeof v !== "object") return undefined;
  if (ok(v)) return v;
  return find(v.props.children as V, ok);
};

describe("the standing-yes row", () => {
  for (const lang of ["zh", "en"] as const)
    test(`${lang}: its words, and on and off keep the other Auto settings`, async () => {
      const { A } = await import("../src/app.ts");
      const { StandingYesRow } = await import("../src/partner-story.tsx");
      const { Toggle } = await import("../src/controls.tsx");
      A.L = strings(lang);
      const sent: unknown[] = [];
      const send = A.send;
      (A as any).send = (f: unknown) => sent.push(f);
      try {
        A.settings = { autos: { examples: true } } as any;
        for (const on of [true, false]) {
          const row = find(StandingYesRow() as V, (x) => x.type === Toggle)!;
          expect(row.props.label).toBe(lang === "zh" ? "你的规矩以内的同事请求，直接替你办" : "Handle colleagues' requests your rules cover");
          expect(String(row.props.help)).toContain(lang === "zh" ? "说一声「停」" : "Say “stop” to stop it");
          expect(row.props.checked).toBe(!on);
          (row.props.onChange as (v: boolean) => void)(on);
          expect(A.settings!.autos).toEqual({ examples: true, standingYes: on });
        }
        expect(sent).toHaveLength(2);
      } finally {
        (A as any).send = send;
      }
    });
});
