// D1144: what the one card at an opened task's composer may offer (the Mac's steer_test.go).
import { expect, test } from "bun:test";
import type { Candidate, DeviceView } from "@ducter/protocol";
import { agentsOn, computerRows, currentOf, draftOf, modelsOn } from "../src/steer.ts";

const fit = { kind: "fit" } as const;
// hel runs it on Codex; Claude Code there twice (opus out, sonnet can); the MacBook's Claude Code
// can, its Codex isn't installed; the NUC sleeps.
const list = [
  { harness: "claude-code", model: "opus", device: "local", deviceName: "hel", blocked: "reserve", reason: fit },
  { harness: "codex", current: true, device: "local", deviceName: "hel", reason: { kind: "current" } },
  { harness: "claude-code", model: "sonnet", device: "local", deviceName: "hel", reason: fit },
  { harness: "claude-code", model: "opus", device: "dev_mac", deviceName: "MacBook", reason: fit },
  { harness: "codex", device: "dev_mac", deviceName: "MacBook", blocked: "not_installed", reason: fit },
  { harness: "codex", device: "dev_nuc", deviceName: "NUC", waits: "asleep", reason: fit },
] as unknown as Candidate[];
const dev = (id: string, state: string) => ({ id, name: id, state }) as DeviceView;

test("one row an agent, the one doing it first, by its row that can", () => {
  expect(agentsOn(list, "local").map((c) => [c.harness, c.model])).toEqual([["codex", undefined], ["claude-code", "sonnet"]]);
});

test("a computer: the same agent, else another that can; asleep or away can't be moved to now", () => {
  const rows = computerRows([dev("local", "awake"), dev("dev_mac", "awake"), dev("dev_nuc", "asleep"), dev("dev_pi", "unreachable")], list, "codex");
  expect(rows[0]!.doer?.current).toBe(true);
  expect(rows[1]!.doer?.harness).toBe("claude-code");
  expect(rows[2]!.doer).toBeUndefined();
  expect(rows[2]!.no?.waits).toBe("asleep");
  expect(rows[3]!.doer).toBeUndefined();
});

test("back to who and where it is now is no draft; another computer is", () => {
  const cur = currentOf(list);
  expect(draftOf(cur, list[1]!, undefined)).toBeUndefined();
  expect(draftOf(cur, list[3]!, "opus")).toMatchObject({ harness: "claude-code", device: "dev_mac", model: "opus" });
});

test("a computer's own model list, else the one for any computer", () => {
  const rows = [
    { harness: "codex", models: [{ id: "a", label: "A" }] },
    { harness: "codex", device: "dev_mac", models: [{ id: "b", label: "B" }] },
  ] as never;
  expect(modelsOn(rows, "codex", "dev_mac").map((m) => m.id)).toEqual(["b"]);
  expect(modelsOn(rows, "codex", "dev_nuc").map((m) => m.id)).toEqual(["a"]);
  expect(modelsOn(rows, "pi", "dev_mac")).toEqual([]);
});
