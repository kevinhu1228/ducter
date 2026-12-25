// D1150: a task on another computer has its done report looked at there: the files and commits it names.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EvidenceRef, Place } from "@ducter/protocol";
import type { WorkerLink } from "@ducter/protocol/src/internal.ts";
import { remoteOps } from "../src/remote.ts";
import { createWorkerHost } from "../src/worker-host.ts";

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-evidence-")))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const linkTo = (call: (op: string, args: object) => Promise<unknown>) => ({ id: "w", name: "Mac mini", online: () => true, onOnline: () => () => {}, call }) as unknown as WorkerLink;

test("a worker looks at the refs in its own copy; an older one leaves them the task's word", async () => {
  writeFileSync(join(dir, "report.md"), "done\n");
  const sent: { id?: number; ok?: boolean; result?: unknown; error?: string }[] = [];
  const host = createWorkerHost({ dataDir: join(dir, ".ducter"), harness: {} as never, mainBase: "http://main", deviceToken: "dvc", send: (f) => sent.push(f), home: dir });
  let n = 0;
  const link = linkTo(async (op, args) => {
    const id = ++n;
    await host.handle({ t: "req", id, op, args } as never);
    const r = sent.find((f) => f.id === id)!;
    if (!r.ok) throw new Error(r.error ?? "failed");
    return r.result;
  });
  const place = { kind: "folder", device: "w", path: dir } as unknown as Place;
  const refs = [
    { kind: "file", label: "the report", ref: "report.md" },
    { kind: "file", label: "the figures", ref: "figures.csv" },
    { kind: "test", label: "42 tests pass", ref: "bun test" },
  ] as EvidenceRef[];
  expect((await remoteOps(link).evidence!(place, dir, refs))?.map((e) => e.check)).toEqual(["verified", "missing", undefined]);
  const old = linkTo(async (op) => Promise.reject(new Error(`unknown op ${op}`)));
  expect(await remoteOps(old).evidence!(place, dir, refs)).toBeUndefined();
});
