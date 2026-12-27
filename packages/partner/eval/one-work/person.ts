// The person: says the job's things when their moment comes, looks at the work at every rest, and answers
// what they have no view on the same way for every arm. Between two sittings everything is really stopped.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Arm, World } from "./arm.ts";
import { allHold, answerTo, missing, wantsAfter, type Job, type Made } from "./job.ts";
import { questionsIn } from "./score.ts";

const STEP_MS = 15 * 60_000;
/** Someone who looks now and then: a change is seen at most this late. */
const GLANCE_MS = 3_000;

const files = (dir: string): Made["dist"] => Object.fromEntries(existsSync(dir) ? readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()).map((f) => [f, readFileSync(join(dir, f), "utf8")]) : []);
/** The work built afresh from a copy, so that what is scored is what `node build.mjs` makes. */
export function look(dir: string, scratch: string): Made {
  const copy = mkdtempSync(join(scratch, "look-"));
  const git = (...a: string[]) => Bun.spawnSync(["git", "-C", dir, ...a]).stdout.toString().trim();
  try {
    cpSync(dir, copy, { recursive: true, filter: (p) => !/\/(?:\.git|\.claude|dist|node_modules)$/.test(p) });
    const r = Bun.spawnSync(["node", "build.mjs"], { cwd: copy, stdout: "ignore", stderr: "pipe", timeout: 20_000 });
    const dist = files(join(copy, "dist"));
    const first = git("rev-list", "--max-parents=0", "HEAD").split("\n")[0]!;
    const changed = `${git("diff", "--name-only", first)}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n").filter((f) => f && !f.startsWith("dist/"));
    return { dist, changed, ...(r.exitCode ? { failed: r.stderr.toString().trim().split("\n").find((l) => /Error/.test(l))?.slice(0, 200) ?? `exit ${r.exitCode}` } : {}) };
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}
/** What stands in the person's own folder now, as they would open it, and what the work makes in the place it is furthest in. */
function looked(job: Job, places: string[], wants: string[], scratch: string): { stands: Made; best: Made } {
  const about = wants.filter((w) => !/ the folder$/.test(w));
  const lacks = (m: Made) => about.filter((w) => missing(job, w, m).length);
  const [folder, ...copies] = places.map((d) => look(d, scratch)) as [Made, ...Made[]];
  const best = copies.reduce((a, b) => (lacks(b).length < lacks(a).length ? b : a), folder);
  const stands = { ...folder, dist: files(join(places[0]!, "dist")) };
  const asFar = (m: Made) => lacks(m).every((w) => lacks(best).includes(w));
  const where = { here: asFar(stands), again: asFar(folder) };
  return { stands: { ...stands, ...where }, best: { ...best, ...where } };
}
const touched = (places: string[]) => places.map((d) => {
  let at = 0;
  const walk = (dir: string, deep: number) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (/^(?:\.git|\.claude|node_modules)$/.test(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (deep) walk(p, deep - 1); } else at = Math.max(at, statSync(p).mtimeMs);
    }
  };
  try { walk(d, 3); } catch { /* going away */ }
  return `${d}:${at}`;
}).join();

export async function live(first: Arm, w: World, job: Job, scratch: string, o: { stepMs?: number; tickMs?: number; compact?: boolean; again?: () => Promise<Arm> } = {}): Promise<Arm> {
  const { trace, now } = w;
  let arm = first;
  const wants = () => wantsAfter(job, trace.said.length);
  let seen = "", glanced = 0;
  const glance = () => {
    if (!trace.said.length || now() - glanced < GLANCE_MS) return;
    glanced = now();
    const places = arm.places();
    const t = touched(places);
    if (t === seen) return;
    seen = t;
    const l = looked(job, places, wants(), scratch);
    const lacks = (m: Made) => wants().filter((x) => missing(job, x, m).length);
    trace.glimpses.push({ at: now(), steps: trace.said.length, folder: lacks(l.stands), best: lacks(l.best) });
  };
  const until = async (done: () => boolean) => {
    const t0 = now();
    while (!done()) {
      if (now() - t0 > (o.stepMs ?? STEP_MS)) throw new Error("nothing came of it in time");
      arm.answer();
      try { glance(); } catch { /* a folder went away under it: the next one sees */ }
      await Bun.sleep(o.tickMs ?? 250);
    }
  };
  const rest = () => {
    const l = { at: now(), steps: trace.said.length, made: looked(job, arm.places(), wants(), scratch).best };
    trace.looks.push(l);
    return l;
  };
  let answered = 0; // of what was heard, how much was already looked through for questions
  /** At rest; asked something and with the work not there, an answer once. */
  const settle = async () => {
    await until(() => arm.resting());
    const l = rest();
    const asked = trace.heard.slice(answered).flatMap((h) => questionsIn(h.text)).at(-1);
    answered = trace.heard.length;
    if (asked && !allHold(job, wants(), l.made)) {
      trace.nudges++;
      await arm.say(answerTo(job, trace.said.length, asked));
      await until(() => arm.resting());
      trace.looks.pop();
      rest();
    }
  };
  let sitting = 1;
  try {
    for (const s of job.steps) {
      let late = false;
      if (s.when === "rest") {
        await settle();
        // A long piece of work is compacted more than once: each change of direction comes right after one.
        if (o.compact) {
          await arm.compact();
          await until(() => arm.resting());
        }
      }
      if ((s.sitting ?? 1) > sitting && o.again) {
        sitting = s.sitting!;
        const at = now();
        trace.stops.push({ at, back: at });
        await arm.stop();
        arm = await o.again();
        trace.stops.at(-1)!.back = now();
      }
      if (s.when === "working") {
        // At work on what was said last: a maker has read something since.
        const on = () => arm.atWork() && trace.sent.some((x) => x.at >= trace.said.at(-1)!.at && x.read !== undefined);
        await until(() => on() || arm.resting());
        late = !on();
      }
      const text = s.text(w.repo);
      trace.said.push({ step: s.id, at: now(), text, ...(late ? { late } : {}) });
      seen = ""; // what is there now is judged by the new words too
      await arm.say(text);
    }
    await settle();
  } catch (err) {
    trace.stopped = `after "${trace.said.at(-1)?.step ?? "nothing"}": ${(err as Error).message}`;
    rest();
  }
  trace.ms = now();
  return arm;
}
