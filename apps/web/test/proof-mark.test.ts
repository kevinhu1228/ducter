// D1150: a check mark is earned. "42 tests pass" is the task's word until Ducter looked at it.
import { expect, test } from "bun:test";
import type { EvidenceRef } from "@ducter/protocol";
import { proofMark } from "../src/store.ts";

const ev = (o: Partial<EvidenceRef>): EvidenceRef => ({ kind: "test", label: "42 tests pass", ref: "bun test", ...o }) as EvidenceRef;

test("only what Ducter looked at itself has a tick", () => {
  for (const kind of ["test", "ci", "diff", "file", "log"] as const) {
    expect(proofMark(ev({ kind }))).toBe("none");
    expect(proofMark(ev({ kind, check: "verified" }))).toBe("tick");
    expect(proofMark(ev({ kind, check: "missing" }))).toBe("cross");
  }
});
