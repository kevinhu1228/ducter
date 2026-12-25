import { expect, test } from "bun:test";

// A device can come back while Switch who does it is open. The group header reads the new
// devices frame; ask for candidates again so their waits do not remain from the old one.
test("an open switch refreshes its candidates when devices change", async () => {
  const { A } = await import("../src/app.ts");
  const sent: any[] = [];
  A.send = (f) => void sent.push(f);
  A.switchFor = "";
  A.candidates.delete("t_switch");
  const devices = (state: string) =>
    ({
      t: "devices",
      devices: [{ id: "dev_mac", name: "MacBook", kind: "laptop", state, harnesses: [], abilities: [] }],
      reach: { clients: [] },
    }) as any;
  const requests = () => sent.filter((f) => f.t === "candidates" && f.taskId === "t_switch").length;

  A.receive(devices("unreachable"));
  A.openSwitch("t_switch");
  expect(requests()).toBe(1);
  A.receive({
    t: "candidates",
    taskId: "t_switch",
    candidates: [{ harness: "codex", device: "dev_mac", deviceName: "MacBook", waits: "unreachable", reason: { kind: "fit" } }],
  } as any);
  expect(A.candidates.get("t_switch")?.[0]?.waits).toBe("unreachable");

  sent.length = 0;
  A.receive(devices("awake"));
  expect(requests()).toBe(1);
  A.receive({
    t: "candidates",
    taskId: "t_switch",
    candidates: [{ harness: "codex", device: "dev_mac", deviceName: "MacBook", reason: { kind: "fit" } }],
  } as any);
  expect(A.candidates.get("t_switch")?.[0]?.waits).toBeUndefined();
  expect(A.devices?.[0]?.state).toBe("awake");

  A.openSwitch("t_switch"); // close
  sent.length = 0;
  A.receive(devices("unreachable"));
  expect(requests()).toBe(0);
  A.candidates.delete("t_switch");
});

// D1144: a move is said by the chip when it is done and in its card when it is refused; closed, a toast.
test("a move's answer lands where it was made", async () => {
  const { A } = await import("../src/app.ts");
  const { strings } = await import("../src/i18n.ts");
  A.L = strings("en");
  const toasts: string[] = [];
  const toast = A.toast;
  A.toast = ((s: string) => void toasts.push(s)) as typeof A.toast;
  try {
    A.send = () => {};
    A.switchFor = "";
    A.tuneSaid.clear();
    const answer = (over: object) => A.receive({ t: "action_result", taskId: "t_mv", action: "switch", ...over } as any);
    A.openSwitch("t_mv", "main");
    A.switchTask("t_mv", "codex", undefined, "MacBook", "dev_mac");
    answer({ ok: false, message: "no room there" });
    expect(A.switchFor).toBe("t_mv");
    expect(A.switchErr).toEqual({ task: "t_mv", text: A.L.t("who.failed", "no room there") });
    expect(A.switching).toBe("");
    A.switchTask("t_mv", "codex", undefined, "MacBook", "dev_mac");
    expect(A.switchErr).toBeUndefined();
    // Another task's answer is not this move's.
    A.receive({ t: "action_result", taskId: "t_other", action: "switch", ok: true } as any);
    expect(A.switching).toBe("MacBook");
    answer({ ok: true });
    expect(A.switchFor).toBe("");
    expect(A.tuneSaid.get("t_mv")?.text).toBe(A.L.t("who.done", "MacBook"));
    expect(toasts).toEqual([]);
    answer({ ok: false, message: "gone" });
    expect(toasts).toEqual([A.L.t("who.failed", "gone")]);
  } finally {
    A.toast = toast;
    A.tuneSaid.clear();
    A.switchErr = undefined;
  }
});
