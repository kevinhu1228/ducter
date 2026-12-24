// D1127: a download that broke off, said as that; the Mac's clone_whole_test.go checks the same.
import { expect, test } from "bun:test";
import type { CantStart } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";

const BROKE: CantStart = { why: "clone_failed", download: true, computer: "Macbook Pro M3", what: "mem", device: "w1", harness: "claude-code", elsewhere: { device: "w2", name: "haswell" }, more: "error: RPC failed; curl 18" };

test("the connection is named, the copy elsewhere is the first fix, and trying again stays offered", async () => {
  const { A } = await import("../src/app.ts");
  const { cantDetail, cantFixes, cantLine, cantMore } = await import("../src/cant.tsx");
  A.L = strings("en");
  expect(cantLine(BROKE)).toBe("Couldn't start: mem's code couldn't be downloaded to Macbook Pro M3 because its connection to the Git host broke off");
  A.L = strings("zh");
  expect(cantLine(BROKE)).toBe("没能开始：mem 的代码没能下载到 Macbook Pro M3 上，它和 Git 服务器的连接断了");
  expect(cantFixes(BROKE).map((f) => [f.act, f.kind])).toEqual([["start_at", "primary"], ["reopen", "secondary"], ["why", "text"]]);
  expect([cantDetail(BROKE), cantMore(BROKE)]).toEqual([undefined, "error: RPC failed; curl 18"]);
  // Without the field, as a client from before reads it: still true.
  expect(cantLine({ ...BROKE, download: undefined })).toBe("没能开始：mem 的代码没能拉到 Macbook Pro M3 上");
});
