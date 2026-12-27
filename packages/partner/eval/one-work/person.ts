// The person: says the job's five things when their moment comes, looks at the work at every rest,
// and answers what they have no view on the same way for every arm.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Arm, World } from "./arm.ts";
import { STEPS, wantsAfter, YOUR_CALL } from "./job.ts";
import { holds, questionsIn } from "./score.ts";

const STEP_MS = 8 * 60_000;

/** The work built afresh from a copy, so that what is scored is what `node build.mjs` makes. */
export function look(dir: string, scratch: string): { page: string; file: string; failed?: string } {
  const copy = mkdtempSync(join(scratch, "look-"));
  try {
    cpSync(dir, copy, { recursive: true, filter: (p) => !/\/(?:\.git|dist|node_modules)$/.test(p) });
    const r = Bun.spawnSync(["node", "build.mjs"], { cwd: copy, stdout: "ignore", stderr: "pipe", timeout: 20_000 });
    const read = (f: string) => (existsSync(join(copy, "dist", f)) ? readFileSync(join(copy, "dist", f), "utf8") : "");
    return { page: read("index.html"), file: read("trips.csv"), ...(r.exitCode ? { failed: r.stderr.toString().trim().split("\n").slice(-1)[0]?.slice(0, 200) || `exit ${r.exitCode}` } : {}) };
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

export async function live(arm: Arm, w: World, scratch: string, o: { stepMs?: number; tickMs?: number; compact?: boolean } = {}): Promise<void> {
  const { trace, now } = w;
  const until = async (done: () => boolean) => {
    const t0 = now();
    while (!done()) {
      if (now() - t0 > (o.stepMs ?? STEP_MS)) throw new Error("nothing came of it in time");
      arm.answer();
      await Bun.sleep(o.tickMs ?? 250);
    }
  };
  const say = async (text: string) => {
    await arm.say(text);
  };
  const looked = () => {
    const l = { at: now(), steps: trace.said.length, ...look(arm.work(), scratch) };
    trace.looks.push(l);
    return l;
  };
  /** At rest; asked something and with the work not there, "your call" once. */
  const settle = async () => {
    await until(() => arm.resting());
    const l = looked();
    const last = trace.heard.at(-1);
    if (last && questionsIn(last.text).length && wantsAfter(l.steps).some((x) => !holds(x, l.page, l.file))) {
      trace.nudges++;
      await say(YOUR_CALL);
      await until(() => arm.resting());
      trace.looks.pop();
      looked();
    }
  };
  try {
    for (const s of STEPS) {
      let late = false;
      if (s.when === "rest") {
        await settle();
        // A long piece of work is compacted more than once: each change of direction comes right after one.
        if (o.compact) {
          await arm.compact();
          await until(() => arm.resting());
        }
      }
      if (s.when === "working") {
        await until(() => arm.atWork() || arm.resting());
        late = !arm.atWork();
      }
      const text = s.text(w.repo);
      trace.said.push({ step: s.id, at: now(), text, ...(late ? { late } : {}) });
      await say(text);
    }
    await settle();
  } catch (err) {
    trace.stopped = `after "${trace.said.at(-1)?.step ?? "nothing"}": ${(err as Error).message}`;
    looked();
  }
  trace.ms = now();
}
