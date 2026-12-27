// D1199: what the reader's answer comes to (the wording itself is checked by eval/straight/run.ts).
import { expect, test } from "bun:test";
import { DUCTER, workPick } from "../src/straight-read.ts";

test("one work for every matter gets the words; two works, Ducter or a ? is Ducter's", () => {
  const to = (...t: unknown[]) => workPick({ matters: t.map((x) => ({ about: "x", to: x })) });
  expect(to("B")).toBe("B");
  expect(to("B", " B ")).toBe("B");
  for (const other of [to("A", "B"), to("B", "Ducter"), to("?"), to("Ducter"), to(null), to()]) expect(other).toBe(DUCTER);
  expect(workPick({ to: ["B"] })).toBeUndefined(); // not the shape asked for: asked once more
});
