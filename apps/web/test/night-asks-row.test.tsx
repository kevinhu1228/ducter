// D846 phase 1: 夜里可以替你问同事的伙伴 / At night, ask colleagues' partners for you. Turning it on keeps
// the rest of `peers`: the wide Settings window's pane list reads `peers.muted` (peersShown), and a
// patch that replaced the whole object broke every Settings page at 1000 (the lead's review, 2026-12-05).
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

describe("the night-asks row", () => {
  for (const lang of ["zh", "en"] as const)
    test(`${lang}: on and off keep the other peers settings, and the wide pane list still draws`, async () => {
      const { A } = await import("../src/app.ts");
      const { NightAsksRow } = await import("../src/partner-story.tsx");
      const { peersPageShown } = await import("../src/memory.tsx");
      const { Toggle } = await import("../src/controls.tsx");
      A.L = strings(lang);
      const sent: unknown[] = [];
      const send = A.send;
      (A as any).send = (f: unknown) => sent.push(f);
      try {
        A.settings = { peers: { reach: "own", trusted: ["reviewer"], muted: ["noisy"], allowed: ["wen (dev team)"] } } as any;
        for (const on of [true, false]) {
          const row = find(NightAsksRow() as V, (x) => x.type === Toggle)!;
          expect(row.props.label).toBe(lang === "zh" ? "夜里可以替你问同事的伙伴" : "At night, ask colleagues' partners for\u00a0you");
          expect(row.props.checked).toBe(!on);
          (row.props.onChange as (v: boolean) => void)(on);
          expect(A.settings!.peers).toEqual({ reach: "own", trusted: ["reviewer"], muted: ["noisy"], allowed: ["wen (dev team)"], knowledgeAsks: on });
          // What the wide window draws beside the pane: never throws on the patched settings.
          expect(() => peersPageShown()).not.toThrow();
          expect(peersPageShown()).toBe(true);
        }
        expect(sent).toHaveLength(2);
        // A home with no peers settings yet: the defaults, never a half object.
        A.settings = {} as any;
        (find(NightAsksRow() as V, (x) => x.type === Toggle)!.props.onChange as (v: boolean) => void)(true);
        expect(A.settings!.peers).toEqual({ reach: "own", trusted: [], muted: [], knowledgeAsks: true });
        expect(() => peersPageShown()).not.toThrow();
      } finally {
        (A as any).send = send;
      }
    });
});
