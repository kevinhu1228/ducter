// D483: a task in a folder named in Chinese (or with spaces) resumes its own session. On hel,
// task b7gw6r2e's Antigravity session in /root/ducter/worktrees/mem/在-hel-用-gemini-审改-mem-长文案并开-pr
// was refused on resume: agy lists a session's cwd as the escaped pathname of its file URL, OAR
// compared it to the raw path, and the runner started afresh. Ducter patched OAR's directory
// identity until D996; OAR now decodes agy's listing once where it is read
// (normalizeAntigravityListedCwd), and keeps a folder literally named with escapes distinct, so
// the patch is gone. This checks OAR's own resume guard against a fake ACP listing.
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const dist = join(dirname(Bun.resolveSync("@botiverse/oar", import.meta.dir)));
const { refuseResumeElsewhere } = (await import(join(dist, "shared/acp/resume-cwd.js"))) as {
  refuseResumeElsewhere: (process: unknown, sessionId: string, cwd: string, timeoutMs: number, normalizeListedCwd?: (cwd: string) => string) => Promise<void>;
};
const { normalizeAntigravityListedCwd } = (await import(join(dist, "runtimes/antigravity/session.js"))) as { normalizeAntigravityListedCwd: (cwd: string) => string };

const root = mkdtempSync(join(tmpdir(), "d483-resume-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const zh = join(root, "在-hel-用-gemini-审改-长文案并开-pr");
const spaced = join(root, "review the copy 再开 PR");
const other = join(root, "另一个-文件夹");
for (const d of [zh, spaced, other]) mkdirSync(d);
const encoded = (p: string) => p.split("/").map((s) => encodeURIComponent(s)).join("/");
/** A fake ACP connection whose session/list reports cwd the way agy does: the escaped pathname. */
const listing = (sessionId: string, cwd: string) => ({
  connection: { agent: { request: async (method: string) => (method === "session/list" ? { sessions: [{ sessionId, cwd }] } : {}) } },
  exited: new Promise(() => {}),
});

test("agy's escaped listing of a Chinese or spaced folder resumes there; another folder is refused", async () => {
  await expect(refuseResumeElsewhere(listing("s1", encoded(zh)), "s1", zh, 1000, normalizeAntigravityListedCwd)).resolves.toBeUndefined();
  await expect(refuseResumeElsewhere(listing("s2", encoded(spaced)), "s2", spaced, 1000, normalizeAntigravityListedCwd)).resolves.toBeUndefined();
  await expect(refuseResumeElsewhere(listing("s3", encoded(other)), "s3", zh, 1000, normalizeAntigravityListedCwd)).rejects.toThrow(/lives in/);
});

test("a folder literally named with escapes stays its own folder", async () => {
  const literal = join(root, encodeURIComponent("在-hel"));
  const real = join(root, "在-hel");
  mkdirSync(literal);
  mkdirSync(real);
  // agy escapes the literal folder's own percent signs; decoded once, it is that folder, not 在-hel.
  await expect(refuseResumeElsewhere(listing("s4", encoded(literal)), "s4", literal, 1000, normalizeAntigravityListedCwd)).resolves.toBeUndefined();
  await expect(refuseResumeElsewhere(listing("s5", encoded(literal)), "s5", real, 1000, normalizeAntigravityListedCwd)).rejects.toThrow(/lives in/);
});
