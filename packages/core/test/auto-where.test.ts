// D-PENDING-WHEREWHOAMI: an inbox Auto's file decides where its items run (core/src/auto-where.ts).
// Fake machines: the home, haswell (a server worker) and the author's "Macbook Pro M3" (a hel worker
// named with spaces, device d1f365f665), each with the agents the devices frame reports.
import { describe, expect, test } from "bun:test";
import type { DeviceHarness } from "@ducter/protocol";
import { autoWhere, computerNamed } from "../src/auto-where.ts";
import type { Computer } from "../src/candidates.ts";

const agent = (harness: string, over: Partial<DeviceHarness> = {}): DeviceHarness => ({ harness, installed: true, loggedIn: true, canBePartner: false, ...over });
const box = (id: string, name: string, harnesses: DeviceHarness[], state: Computer["state"] = "awake", home = false): Computer => ({ id, name, home, state, alwaysOn: !home, mac: name.includes("Mac"), harnesses });
const settings = { brain: { harness: "claude-code" } } as Parameters<typeof autoWhere>[2]["settings"];
const comps = (over: { haswell?: Computer["state"]; m3?: Computer["state"]; codexOnHaswell?: Partial<DeviceHarness> } = {}): Computer[] => [
  box("local", "hel", [agent("claude-code")], "awake", true),
  box("dvc-haswell", "haswell", [agent("codex", over.codexOnHaswell), agent("claude-code")], over.haswell ?? "awake"),
  box("d1f365f665", "Macbook Pro M3", [agent("codex"), agent("claude-code")], over.m3 ?? "awake"),
];
const at = (file: Parameters<typeof autoWhere>[0], c: Computer[] | undefined, lang = "en") => autoWhere(file, c, { title: "mem-release", lang, settings });

describe("an inbox Auto's items run where its file says", () => {
  test("the named computer with the named agent: haswell with Codex", () => {
    expect(at({ computer: "haswell", agent: "codex" }, comps())).toEqual({ device: "dvc-haswell", deviceName: "haswell", harness: "codex" });
  });

  test("a computer named as Ducter shows it, spaces included: Macbook Pro M3 (any case, or its id)", () => {
    expect(at({ computer: "Macbook Pro M3", agent: "codex" }, comps())).toEqual({ device: "d1f365f665", deviceName: "Macbook Pro M3", harness: "codex" });
    expect(at({ computer: "macbook pro m3" }, comps())).toEqual({ device: "d1f365f665", deviceName: "Macbook Pro M3" });
    expect(computerNamed(comps(), "d1f365f665")?.name).toBe("Macbook Pro M3");
    expect(computerNamed(comps(), "Macbook Pro")).toBeUndefined();
  });

  test("the home by its name or as local", () => {
    expect(at({ computer: "local" }, comps())).toEqual({ device: "local", deviceName: "hel" });
    expect(at({ computer: "hel" }, comps())).toEqual({ device: "local", deviceName: "hel" });
  });

  test("offline: said once, in one line, and Ducter picks the computer; the agent holds where it is ready", () => {
    const r = at({ computer: "haswell", agent: "codex" }, comps({ haswell: "unreachable" }));
    expect(r).toEqual({ harness: "codex", said: "mem-release's file asks for haswell, which can't be reached now, so this one runs where Ducter picks." });
    // The agent lives only on the computer that is away: Ducter picks the agent too, said in the same line.
    expect(at({ computer: "Macbook Pro M3", agent: "pi" }, [...comps({ m3: "unreachable" }).slice(0, 2), box("d1f365f665", "Macbook Pro M3", [agent("pi")], "unreachable")])).toEqual({
      said: "mem-release's file asks for Macbook Pro M3, which can't be reached now, so this one runs where Ducter picks. pi isn't ready on any other computer now, so Ducter picks the agent too.",
    });
    const zh = at({ computer: "Macbook Pro M3" }, comps({ m3: "asleep" }), "zh-CN");
    expect(zh).toEqual({ said: "mem-release 的文件写的是 Macbook Pro M3，它现在睡着了，这件先放在 Ducter 选的电脑上做。" });
  });

  test("a computer that isn't Ducter's: said, never guessed", () => {
    expect(at({ computer: "raspberry" }, comps())).toEqual({ said: "mem-release's file asks for raspberry, which isn't one of Ducter's computers, so this one runs where Ducter picks." });
  });

  test("the agent missing there: the computer holds, the agent is Ducter's pick there, said once", () => {
    expect(at({ computer: "haswell", agent: "codex" }, comps({ codexOnHaswell: { loggedIn: false } }))).toEqual({
      device: "dvc-haswell",
      deviceName: "haswell",
      said: "mem-release's file asks for Codex on haswell, which isn't signed in there, so another agent there does this one.",
    });
    expect(at({ computer: "haswell", agent: "pi" }, comps())?.said).toContain("isn't installed there");
  });

  test("no computer and no agent named: nothing changes (Ducter places it as any task)", () => {
    expect(at({}, comps())).toBeUndefined();
    expect(at({ computer: "auto", agent: "auto" }, comps())).toBeUndefined();
  });

  test("no device info: no opinion on the computer; the agent as written", () => {
    expect(at({ computer: "haswell", agent: "codex" }, undefined)).toEqual({ harness: "codex" });
  });
});
