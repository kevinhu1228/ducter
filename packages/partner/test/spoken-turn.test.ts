// D876: words said aloud in a talk reach the partner with one line saying the reply is
// heard, and which tasks' questions are open (so a spoken yes is never guessed); a typed turn has none.
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPartner } from "../src/index.ts";
import { spokenTurn } from "../src/partner.ts";
import { FakeClock, fakeCore, fakeRunner, type Script } from "./fakes.ts";

const ok: Script = (_i, s) => {
  s.say("ok");
  s.end();
};

function setup() {
  const clock = new FakeClock();
  const base = fakeCore(clock, mkdtempSync(join(tmpdir(), "ducter-partner-spoken-")));
  const fr = fakeRunner(ok);
  fr.bindCards(base.cards);
  const partner = createPartner(base.core, fr.runner, { now: clock.now, persistState: false, onError: () => {}, settleMs: 0 });
  const say = (text: string, spoken?: true, dictated?: true) => partner.onTrigger(base.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text, ...(spoken ? { spoken } : {}), ...(dictated ? { dictated } : {}) } }));
  const last = () => fr.sessions.at(-1)!.inputs.at(-1)!;
  return { partner, say, last };
}

test("a spoken turn carries the said-aloud line; a typed one doesn't", async () => {
  const { partner, say, last } = setup();
  say("我那几个任务怎么样了", true);
  await partner.idle();
  expect(last()).toContain("[said aloud]");
  expect(last()).toContain("No task's question is open now.");
  say("再说一句");
  await partner.idle();
  expect(last()).not.toContain("[said aloud]");
});

test("the line names each open question, so a yes said aloud is asked about, not guessed", () => {
  const line = spokenTurn([
    { title: "foo: 修不稳定的 TTL 测试", question: "要不要把 lru 的测试也改成 fake clock？" },
    { title: "hawdb: checkpoint 间隔改成 30 秒", question: "要不要重新生成恢复时间表？" },
  ]);
  expect(line).toContain("Tasks' questions open now (2)");
  expect(line).toContain('"foo: 修不稳定的 TTL 测试" asks "要不要把 lru 的测试也改成 fake clock？"');
  expect(line).toContain("act on none and ask which");
});

test("words from speech (dictated or said in a talk) carry the heard line; typed words don't", async () => {
  const { partner, say, last } = setup();
  say("把 Memory Leak 发一个 rc", undefined, true);
  await partner.idle();
  expect(last()).toContain("[heard]");
  expect(last()).not.toContain("[said aloud]");
  say("我那几个任务怎么样了", true);
  await partner.idle();
  expect(last()).toContain("[heard]");
  expect(last()).toContain("[said aloud]");
  say("typed");
  await partner.idle();
  expect(last()).not.toContain("[heard]");
});
