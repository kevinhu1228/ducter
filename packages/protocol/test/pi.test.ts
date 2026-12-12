// D1013: which command starts pi: Ducter's own copy under Ducter's Node, anyone else's as it is.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { piOwnCommand } from "../src/pi.ts";

test("D1013: Ducter's Node is named only for the pi Ducter installed; the person's own copy, no pi, no tools Node and Windows are left as they are", () => {
  const bin = join("/d", "tools", "node", "bin");
  const own = join(bin, "pi");
  const node = join(bin, "node");
  const base = { dataDir: "/d", which: () => own, exists: (p: string) => p === node, platform: "linux" };
  expect(piOwnCommand(base)).toEqual([node, own]);
  expect(piOwnCommand({ ...base, which: () => "/usr/local/bin/pi" })).toBeUndefined();
  expect(piOwnCommand({ ...base, which: () => null })).toBeUndefined();
  expect(piOwnCommand({ ...base, exists: () => false })).toBeUndefined();
  expect(piOwnCommand({ ...base, platform: "win32" })).toBeUndefined();
});
