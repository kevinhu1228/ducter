// Imported first by run.ts: this process reaches nothing of the person's but the agent's own sign-in.
// NODE_ENV=test is what turns off everything of Ducter's that looks at this computer (sessions of other
// agents, gh, the login shell, plugins). It also turns off the lines written for a task's row, the
// answers given for the person and a Keep's judges; the message reader is passed in by hand (ducter.ts).
import { tmpdir } from "node:os";
import { join } from "node:path";
import "../../../../scripts/test/no-mem.ts";

Object.assign(process.env, {
  NODE_ENV: "test",
  DUCTER_MEMORY: "off",
  DUCTER_BRIDGE: "0",
  DUCTER_OUTSIDE: "0",
  DUCTER_PUSH: "off",
  DUCTER_SAVED_KEY: "file",
  GH_CONFIG_DIR: join(tmpdir(), "ducter-one-work-no-gh"), // no such folder: signed in to nothing
});
// Every arm on Ducter's own default window; compactions are asked for instead (person.ts).
for (const k of ["DUCTER_TASK_WINDOW", "DUCTER_TASK_COMPACT_AT"]) delete process.env[k];
