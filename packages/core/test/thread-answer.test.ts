// D1018: the owner's own word in an Auto run's thread answers the run's open card (thread-answer.ts).
import { expect, test } from "bun:test";
import type { Bodies } from "@ducter/protocol";
import type { Decide, DecideQuestion } from "../src/decide.ts";
import { answerFromThread, threadFloor } from "../src/thread-answer.ts";

const PR: Bodies["decision"] = { decisionId: "d_pr", taskId: "t_run", question: "推送包含两处 Rust 测试路径修复的分支，并向 nowledge-co/mem 的 main 开 PR？", goLabel: "开草稿 PR", defaultOption: "hold", reversible: false, untrusted: { from: ["chat"], step: "pr_open", at: { dir: "/x/mem", branch: "fix/a" } } } as Bodies["decision"];

function rig(cards: Bodies["decision"][], pick: string) {
  const open = new Map(cards.map((c) => [c.decisionId, c]));
  const answers: { id: string; option: string; text?: string; extra?: unknown }[] = [];
  const asked: DecideQuestion[] = [];
  const decide: Decide = async (q) => (asked.push(q), { pick, backend: "model", ms: 1 });
  const decisions = {
    pendingOf: (taskId: string) => [...open.values()].filter((c) => c.taskId === taskId).map((c) => c.decisionId),
    get: (id: string) => open.get(id),
    isPending: (id: string) => open.has(id),
    decide: (id: string, option: "go" | "hold" | "reply", text?: string, extra?: unknown) => (answers.push({ id, option, ...(text ? { text } : {}), extra }), open.delete(id), {} as never),
  };
  return { deps: { decisions, decide }, answers, asked };
}
const AT = { messageId: "bound-slack-1", chat: "slack" };

test("a yes in the thread is the owner's Go on the run's PR card, with their words kept", async () => {
  const r = rig([PR], "go");
  expect(await answerFromThread(r.deps, "t_run", "开吧", AT)).toEqual({ decisionId: "d_pr", option: "go" });
  expect(r.answers).toEqual([{ id: "d_pr", option: "go", extra: { thread: { said: "开吧", messageId: "bound-slack-1" } } }]);
  // The model read the card's question and the owner's words, nothing else.
  expect(r.asked[0]!.state).toContain("开草稿 PR");
  expect(r.asked[0]!.state).toContain("开吧");
});

test("a no is Hold; something else about it closes the card with the owner's words (the task reads them); unrelated words leave it", async () => {
  const no = rig([PR], "hold");
  expect((await answerFromThread(no.deps, "t_run", "先别开", AT))?.option).toBe("hold");
  const other = rig([PR], "other");
  expect(await answerFromThread(other.deps, "t_run", "先把标题改成 fix(release): …", AT)).toEqual({ decisionId: "d_pr", option: "reply" });
  expect(other.answers[0]).toMatchObject({ option: "reply", text: "先把标题改成 fix(release): …", extra: { delivered: true } });
  const not = rig([PR], "not");
  expect(await answerFromThread(not.deps, "t_run", "@TJ 你看下这个 RC", AT)).toBeUndefined();
  expect(not.answers).toEqual([]);
});

test("the floor is answered only in Ducter: a payment, a key or a sign-in card is never offered to the model", async () => {
  for (const extra of [{ pay: { amount: "12.00" } }, { key: { env: "API_KEY" } }, { signIn: { site: "stripe.com" } }, { look: { by: "codex", left: ["a flagged step"] } }]) {
    const card = { ...PR, decisionId: "d_floor", ...extra } as unknown as Bodies["decision"];
    expect(threadFloor(card)).toBe(true);
    const r = rig([card], "go");
    expect(await answerFromThread(r.deps, "t_run", "开吧", AT)).toBeUndefined();
    expect(r.asked).toEqual([]);
  }
  expect(threadFloor(PR)).toBe(false);
});

test("only the run's own card, and only while it is open", async () => {
  const other = { ...PR, decisionId: "d_other", taskId: "t_else" } as Bodies["decision"];
  const r = rig([other], "go");
  expect(await answerFromThread(r.deps, "t_run", "开吧", AT)).toBeUndefined();
  // Tapped in Ducter while the model read: nothing more.
  const raced = rig([PR], "go");
  const slow: Decide = async () => (raced.deps.decisions.decide("d_pr", "go"), { pick: "go", backend: "model", ms: 1 });
  expect(await answerFromThread({ ...raced.deps, decide: slow }, "t_run", "开吧", AT)).toBeUndefined();
  expect(raced.answers).toHaveLength(1);
});
