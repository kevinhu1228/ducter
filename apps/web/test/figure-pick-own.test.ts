// #374, D800: Settings' 它的样子 / How it looks for a partner wearing a figure of the person's
// own. The folder's figure is the first chip and the chosen one; picking a built-in switches to it,
// and the folder's chip stays so the person can pick it back. Only the folders the home lists (it
// lists usable ones) show; the add form's picker (own) shows the six only. D-PENDING-588 (#588): with
// folders the picker is two groups, the person's own first, then the six.
import { afterEach, describe, expect, test } from "bun:test";
import type { CustomFigureInfo, PartnerFigureId } from "@ducter/protocol/src/partners.ts";
import { A } from "../src/app.ts";
import { FigurePick, figureName } from "../src/partners.tsx";

const OWL: CustomFigureInfo = { slug: "owl", name: "Hoot", tint: "none", poses: ["idle"], format: "png" };

type Chip = { props: { "aria-checked": boolean; class: string; "data-figure": string; "aria-label": string; onClick: () => void } };
type Group = { props: { class: string; children: Chip[] | Group[] | string } };
const chips = (value: PartnerFigureId, onPick: (f: PartnerFigureId) => void, own?: boolean): Chip[] => {
  const v = FigurePick({ value, look: "sage", onPick, ...(own ? { own } : {}) }) as unknown as Group;
  if (v.props.class === "fig-pick") return v.props.children as Chip[];
  // Two groups: their names, and a fig-pick each.
  return (v.props.children as Group[]).filter((g) => g.props.class.split(" ").includes("fig-pick")).flatMap((g) => g.props.children as Chip[]);
};

describe("How it looks with a figure of your own (#374)", () => {
  const prev = new Map(A.customFigures);
  afterEach(() => {
    A.customFigures = new Map(prev);
  });

  test("the partner's own figure is the first chip, chosen, named by its folder", () => {
    A.customFigures = new Map([["owl", OWL]]);
    const cs = chips("owl", () => {});
    expect(cs.map((c) => c.props["data-figure"])).toEqual(["owl", "pebble", "bun", "sprout", "cloud", "cube", "bean"]);
    expect(cs[0]!.props["aria-checked"]).toBe(true);
    expect(cs[0]!.props.class).toContain(" on");
    expect(cs[0]!.props["aria-label"]).toContain("Hoot");
    expect(cs.filter((c) => c.props["aria-checked"]).length).toBe(1);
    expect(figureName("owl")).toBe("Hoot");
    // D-PENDING-588: two groups, Your figures then Built-in figures, never one wall of seven.
    const root = FigurePick({ value: "owl", look: "sage", onPick: () => {} }) as unknown as Group;
    expect(root.props.class).toBe("fig-groups");
    const parts = root.props.children as Group[];
    expect(parts.map((g) => g.props.class)).toEqual(["small fig-group", "fig-pick yours", "small fig-group", "fig-pick"]);
  });

  test("picking a built-in switches to it; the folder's chip stays and picks it back", () => {
    A.customFigures = new Map([["owl", OWL]]);
    let worn: PartnerFigureId = "owl";
    chips(worn, (f) => (worn = f))[2]!.props.onClick(); // bun
    expect(worn).toBe("bun");
    const after = chips(worn, (f) => (worn = f));
    expect(after[0]!.props["data-figure"]).toBe("owl");
    expect(after[0]!.props["aria-checked"]).toBe(false);
    expect(after[2]!.props["aria-checked"]).toBe(true);
    after[0]!.props.onClick();
    expect(worn).toBe("owl");
    expect(chips(worn, () => {})[0]!.props["aria-checked"]).toBe(true);
  });

  test("no folder: the six only; the add form's picker never shows folders", () => {
    A.customFigures = new Map();
    expect(chips("pebble", () => {}).length).toBe(6);
    A.customFigures = new Map([["owl", OWL]]);
    expect(chips("bun", () => {}, true).map((c) => c.props["data-figure"])).not.toContain("owl");
  });
});
