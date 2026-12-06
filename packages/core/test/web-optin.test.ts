// Explicit per-agent opt-in (`taskAccounts[harness].web`) for harnesses marked `noWebTasks`
// (D416/D241): default stays fail-closed (no_web), while opting an agent in lets explicit user
// choices (New tasks start, rules, pins) or sole-agent fallback run browser tasks on it without
// breaking isolated-first automatic ranking or settings persistence.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DeviceHarness, DeviceView, RuleView, Settings } from "@ducter/protocol";
import { chooseBody, computersOf, fwCandidates, NEW_TASKS, noAgentRefusal, webAllowed } from "../src/candidates.ts";
import { openSettings } from "../src/settings.ts";
import { openLog } from "../src/log.ts";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

const dh = (harness: string, o: Partial<DeviceHarness> = {}): DeviceHarness => ({
  harness,
  installed: true,
  loggedIn: true,
  canBePartner: harness !== "antigravity" && harness !== "devin",
  billing: harness === "pi" ? "usage" : "plan",
  ...(harness === "antigravity" || harness === "devin" ? { noWebTasks: true as const } : {}),
  ...o,
});

const twoComputers = (): DeviceView[] => [
  {
    id: "local",
    name: "Laptop",
    kind: "laptop",
    home: true,
    state: "awake",
    abilities: [{ id: "web", state: "on", where: "ducter" }],
    harnesses: [dh("antigravity"), dh("pi")],
  },
  {
    id: "worker-1",
    name: "Workstation",
    kind: "server",
    home: false,
    state: "awake",
    abilities: [{ id: "web", state: "on", where: "ducter" }],
    harnesses: [dh("antigravity"), dh("pi")],
  },
];

const webRule: RuleView = {
  id: "rule_web_ws",
  text: "More web work on Workstation",
  harness: "",
  match: ["x.com", "web"],
  kinds: ["research", "errand"],
  device: "Workstation",
  where: { web: true },
  createdAt: "2026-12-02T00:00:00Z",
};

const baseSettings = (over: Partial<Pick<Settings, "brain" | "taskAccounts" | "newTasks">> = {}) => ({
  brain: { harness: "claude-code" as const },
  taskAccounts: {},
  ...over,
});

test("default (no opt-in): D241 stays fail-closed and newTasks.agent=antigravity falls back to pi with no_web", () => {
  const settings = baseSettings({ newTasks: { agent: "antigravity" } });
  expect(webAllowed("antigravity", settings)).toBe(false);
  expect(webAllowed("pi", settings)).toBe(true);
  const pick = chooseBody({
    work: { title: "Read this post on x.com", kind: "research" },
    computers: computersOf(twoComputers()),
    needs: { browse: true },
    place: { kind: "browser", profile: "default" },
    settings,
    rules: [webRule],
  });
  expect(pick && !("problem" in pick)).toBe(true);
  if (!pick || "problem" in pick) return;
  expect(pick.harness).toBe("pi");
  expect(pick.device).toBe("Workstation");
  expect(pick.why).toMatchObject({ kind: "unavailable", from: "antigravity", blocked: "no_web", ruleId: NEW_TASKS });
});

test("opt-in (taskAccounts.antigravity.web=true): newTasks.agent=antigravity takes web tasks on the placed computer", () => {
  const settings = baseSettings({
    newTasks: { agent: "antigravity" },
    taskAccounts: { antigravity: { enabled: true, web: true } },
  });
  expect(webAllowed("antigravity", settings)).toBe(true);
  const pick = chooseBody({
    work: { title: "Read this post on x.com", kind: "research" },
    computers: computersOf(twoComputers()),
    needs: { browse: true },
    place: { kind: "browser", profile: "default" },
    settings,
    rules: [webRule],
  });
  expect(pick && !("problem" in pick)).toBe(true);
  if (!pick || "problem" in pick) return;
  expect(pick.harness).toBe("antigravity");
  expect(pick.device).toBe("Workstation");
  expect(pick.why).toMatchObject({ kind: "rule", ruleId: NEW_TASKS, text: "Antigravity" });
});

test("opt-in: automatic unprompted ranking still prefers isolated agents over unisolated opted-in agents", () => {
  const settings = baseSettings({
    taskAccounts: { antigravity: { enabled: true, web: true }, devin: { enabled: true, web: true }, cursor: { enabled: true, web: true } },
  });
  const comps = computersOf([
    {
      id: "local",
      name: "Laptop",
      kind: "laptop",
      home: true,
      state: "awake",
      abilities: [{ id: "web", state: "on", where: "ducter" }],
      // Cursor keeps the person's setup out natively, but its tools can't be denied: it waits too.
      harnesses: [dh("antigravity"), dh("devin"), dh("cursor", { noWebTasks: true }), dh("pi")],
    },
  ]);
  const list = fwCandidates({
    work: { title: "Check prices", kind: "errand" },
    computers: comps,
    needs: { browse: true },
    place: { kind: "browser", profile: "default" },
    settings,
    rules: [],
    every: true,
  });
  expect(list.every((c) => !c.blocked)).toBe(true);
  expect(list[0]!.harness).toBe("pi");
  expect(list.findIndex((c) => c.harness === "cursor")).toBeGreaterThan(list.findIndex((c) => c.harness === "pi"));
  // Explicit pin beats isolated-first auto ranking.
  const pinned = chooseBody({
    work: { title: "Check prices", kind: "errand" },
    computers: comps,
    needs: { browse: true },
    place: { kind: "browser", profile: "default" },
    settings,
    rules: [],
    pinned: { harness: "devin" },
  });
  expect(pinned && !("problem" in pinned) && pinned.harness).toBe("devin");
});

test("opt-in + Use it for tasks off: refusal marks opted-in Antigravity as off-only rather than no_web", () => {
  const settings = baseSettings({
    taskAccounts: {
      antigravity: { enabled: false, web: true },
      pi: { enabled: false },
    },
  });
  const r = noAgentRefusal({
    work: { title: "Read page", kind: "errand" },
    computers: computersOf([twoComputers()[0]!]),
    needs: { browse: true },
    place: { kind: "browser", profile: "default" },
    settings,
    rules: [],
  });
  expect(r.said.why).toEqual([]);
  expect([...r.said.off].sort()).toEqual(["Antigravity", "pi"]);
});

test("settings store: web opt-in persists across reloads, survives enabled toggles, drops cleanly, and reads malformed disk values non-destructively", () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-web-optin-"));
  dirs.push(dir);
  const mk = () => {
    const log = openLog(dir);
    const store = openSettings({
      dataDir: dir,
      log,
      persona: { id: "p1", name: "Ducter", identity: "" },
      push: { settings: () => ({ off: false, quiet: null }), setSettings: () => {} } as any,
    });
    return { log, store };
  };

  // 1. Enable web opt-in alone (defaults enabled: true) and verify persistence across restart.
  const s1 = mk();
  expect(s1.store.set({ taskAccounts: { antigravity: { web: true } } })).toContain("taskAccounts");
  expect(s1.store.get().taskAccounts?.antigravity).toEqual({ enabled: true, web: true });
  // Already-web-capable harness ignores web flag.
  expect(s1.store.set({ taskAccounts: { pi: { web: true } } })).toEqual([]);
  s1.log.close();

  // 2. Reload and toggle `enabled: false` (partial patch from web/Mac UI) — must preserve `web: true`.
  const s2 = mk();
  expect(s2.store.get().taskAccounts?.antigravity).toEqual({ enabled: true, web: true });
  expect(s2.store.set({ taskAccounts: { antigravity: { enabled: false } } })).toContain("taskAccounts");
  expect(s2.store.get().taskAccounts?.antigravity).toEqual({ enabled: false, web: true });
  // Turning web off omits `web` cleanly (shrink-safe).
  expect(s2.store.set({ taskAccounts: { antigravity: { web: false } } })).toContain("taskAccounts");
  expect(s2.store.get().taskAccounts?.antigravity).toEqual({ enabled: false });
  expect("web" in (s2.store.get().taskAccounts?.antigravity ?? {})).toBe(false);
  s2.log.close();

  // 3. Non-destructive corrupt-input read: malformed `web: "yes"` on disk fails closed without rewriting disk.
  const file = join(dir, "settings.json");
  const corrupt = JSON.stringify({ taskAccounts: { antigravity: { enabled: true, web: "yes" } } }, null, 2) + "\n";
  writeFileSync(file, corrupt);
  const s3 = mk();
  expect(s3.store.get().taskAccounts?.antigravity).toEqual({ enabled: true });
  expect(readFileSync(file, "utf8")).toBe(corrupt);
  s3.log.close();
});
