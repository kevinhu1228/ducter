// D1064 (hel, 2026-12-17): a 12/14 round archived three days later showed in Recent as done today
// at :44 every hour. Putting a finished task away keeps when its work ended; a real end still moves it.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createRegistry } from "../src/registry.ts";
import { openTask, tempDir } from "./helpers.ts";

let cleanup = () => {};
afterEach(() => cleanup());

test("parking and archiving a done task keep its end time; finishing moves it", () => {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-14T02:00:00Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  cleanup = () => {
    log.close?.();
    t.cleanup();
  };
  const tasks = createRegistry(log, clock);
  openTask(log, "r1", "12月14日 09:51 round");
  tasks.setState("r1", "working", "hot");
  clock.advance(60_000);
  tasks.setState("r1", "done", "warm");
  const ended = tasks.get("r1")!.updatedAt;
  clock.advance(15 * 60_000);
  tasks.setState("r1", "done", "parked");
  clock.advance(3 * 24 * 3600_000);
  tasks.setState("r1", "done", "archived");
  expect(tasks.get("r1")!.updatedAt).toBe(ended);
  expect(tasks.get("r1")!.residency).toBe("archived");
  // A done task taken up again and finished again is a new end.
  tasks.setState("r1", "working", "hot");
  clock.advance(60_000);
  tasks.setState("r1", "done", "warm");
  expect(tasks.get("r1")!.updatedAt > ended).toBe(true);
});
