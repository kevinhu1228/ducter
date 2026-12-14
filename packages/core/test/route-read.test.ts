// D1022: the DM read: the question it asks, and how its pick becomes a partner.
import { expect, test } from "bun:test";
import { createDecide, type DecideBackend } from "../src/decide.ts";
import { createRouteRead, ROUTE_QUESTION_ID, routeQuestion, type RoutePartner } from "../src/route-read.ts";

const PARTNERS: RoutePartner[] = [
  { id: "default", name: "Ducter", autos: [{ id: "k-mem", title: "Nowledge Mem PR Babysitter", about: "看着 mem 的 PR 直到合并" }] },
  { id: "p4", name: "小玛", about: "增长和内容", autos: [] },
  { id: "home", name: "小家", about: "家里的事", autos: [{ id: "k-rent", title: "每月房租" }] },
];

const via = (pick: string, p?: number) => {
  const backend: DecideBackend = { id: "jev", read: async () => ({ pick, ...(p !== undefined ? { p } : {}) }) };
  return { read: createRouteRead({ decide: createDecide({ backend: () => backend, now: () => 0 }), partners: () => PARTNERS }) };
};

test("the question offers each partner with what it looks after and each Auto by id, the DM's partner as the fallback", () => {
  const q = routeQuestion({ kind: "slack", text: "mem 那个 PR 怎么样了", current: "p4", quietMs: 3 * 3_600_000 }, PARTNERS);
  expect(q).toMatchObject({ door: "route", id: ROUTE_QUESTION_ID, fallback: "p4", chat: "slack" });
  expect(q.options.map((o) => o.id)).toEqual(["default", "p4", "home", "auto:k-mem", "auto:k-rent"]);
  expect(q.options[1]!.says).toContain("last talking with");
  expect(q.state).toContain("looks after: 增长和内容");
  expect(q.state).toContain("Auto id: auto:k-mem");
  expect(q.state).toContain("last talking here with 小玛 (id: p4) (their last words here were 3 hour(s) ago)");
  expect(q.state).toContain('"""mem 那个 PR 怎么样了"""');
});

test("a partner's pick is that partner; an Auto's is the partner keeping it, with the Auto", async () => {
  expect(await via("default").read({ kind: "slack", text: "x", current: "p4" })).toEqual({ to: "default" });
  expect(await via("auto:k-rent").read({ kind: "slack", text: "x", current: "p4" })).toEqual({ to: "home", auto: { id: "k-rent", title: "每月房租" } });
});

test("a low pick, an unknown one, or one partner only leaves the words with the DM's partner", async () => {
  expect(await via("default", 0.4).read({ kind: "slack", text: "x", current: "p4" })).toEqual({ to: "p4" });
  expect(await via("auto:nope").read({ kind: "slack", text: "x", current: "p4" })).toEqual({ to: "p4" });
  const lone = createRouteRead({ decide: async () => ({ pick: "x", backend: "none", ms: 0 }), partners: () => [PARTNERS[0]!] });
  expect(await lone({ kind: "slack", text: "x", current: "default" })).toEqual({ to: "default" });
});
