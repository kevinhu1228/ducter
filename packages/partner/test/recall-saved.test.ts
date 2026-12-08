// D-PENDING-RECALLSAVED: memory_search also finds what the person saved in Nowledge Mem's library
// (articles, web pages, files), as saved items beside their memories. Fakes and a STUB nmem only:
// nothing here reaches the person's real Mem.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compactSaved, createNmemClient, createPartner, type SavedHit } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner, type Script } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-recall-saved-"));

// `artifacts list`'s VERIFIED item shape (packages/core/test/fixtures/mem-artifacts.json), names made up.
const ITEM = {
  id: "src_0a1b2c3d4e5f",
  source_type: "url",
  original_name: "Why your RAG retrieval needs reranking",
  source_url: "https://example.org/blog/rerank",
  space_id: "default",
  lifecycle_state: "parsed",
  summary: "Cross-encoder rerankers fix the top-k precision problem of plain vector search.",
  created_at: "2026-11-30T08:05:04.779556+00:00",
  updated_at: "2026-11-30T08:05:04.779556+00:00",
  document_id: "src_0a1b2c3d4e5f",
  revision: 1,
  is_latest: true,
};

const SAVED: SavedHit[] = [
  { id: "src_rerank00001", title: "Why your RAG retrieval needs reranking", kind: "url", url: "https://example.org/blog/rerank", date: "2026-11-30", snippet: "Cross-encoder rerankers fix the top-k precision problem of plain vector search." },
  { id: "src_kyoto000001", title: "kyoto-3-days.md", kind: "file", date: "2026-11-24", snippet: "Kyoto, three days: Fushimi Inari at dawn." },
];

describe("compactSaved", () => {
  test("reads list's shape: title, kind, where from, when, a short piece", () => {
    const [s] = compactSaved({ sources: [ITEM], total: 1 });
    expect(s).toEqual({ id: "src_0a1b2c3d4e5f", title: "Why your RAG retrieval needs reranking", kind: "url", url: "https://example.org/blog/rerank", date: "2026-11-30", space: "default", snippet: ITEM.summary });
  });

  test("a wrapped hit's matched text wins over the summary; long text is clipped; old versions and repeats dropped", () => {
    const long = "rerank ".repeat(200);
    const out = compactSaved({
      results: [
        { source: ITEM, score: 0.9, highlights: [{ text: long }] },
        { source: { ...ITEM, id: "src_old", is_latest: false } },
        { source: ITEM, score: 0.5 },
        { source: { id: "src_nameless" } },
      ],
    });
    expect(out.length).toBe(1);
    expect(out[0]!.snippet.startsWith("rerank rerank")).toBe(true);
    expect(out[0]!.snippet.length).toBeLessThanOrEqual(240);
  });

  test("bounded, and an unknown shape is nothing", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...ITEM, id: `src_${i}`, document_id: `src_${i}` }));
    expect(compactSaved({ sources: many }).length).toBe(3);
    expect(compactSaved({ nothing: true })).toEqual([]);
    expect(compactSaved(null)).toEqual([]);
  });
});

describe("nmem client: saved (stub binary)", () => {
  function stub(script: string) {
    const dir = tmp();
    const bin = join(dir, "nmem");
    writeFileSync(bin, `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/args"\n${script}\n`);
    chmodSync(bin, 0o755);
    return { bin, args: () => readFileSync(join(dir, "args"), "utf8").trim().split("\n") };
  }

  test("one read-only artifacts search, bounded, in the chosen Space", async () => {
    const s = stub(`echo '${JSON.stringify({ sources: [ITEM] })}'`);
    const r = await createNmemClient({ bin: s.bin }).saved!("-rerank article", 3);
    expect(s.args()).toEqual(["--json", "artifacts", "search", "-n", "4", "--", "-rerank article"]);
    expect(r).toMatchObject({ ok: true, saved: [{ title: "Why your RAG retrieval needs reranking", kind: "url" }] });
    await createNmemClient({ bin: s.bin, identity: () => ({ agentId: "ducter", space: "Work" }) }).saved!("rerank", 9);
    expect(s.args()).toEqual(["--json", "artifacts", "search", "-n", "4", "--space", "Work", "--", "rerank"]);
  });

  test("a failure or an unreadable answer is said, never thrown", async () => {
    expect(await createNmemClient({ bin: stub(`echo 'error: 401 unauthorized' >&2; exit 1`).bin }).saved!("x", 3)).toMatchObject({ ok: false, reason: "not_configured" });
    expect(await createNmemClient({ bin: stub(`echo 'not json'`).bin }).saved!("x", 3)).toMatchObject({ ok: false, reason: "unavailable" });
  });
});

describe("memory_search finds saved items", () => {
  function setup(script: Script, mem: ReturnType<typeof fakeMemory>) {
    const clock = new FakeClock();
    const fc = fakeCore(clock, tmp());
    const fr = fakeRunner(script);
    fr.bindCards(fc.cards);
    const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, onError: () => {}, memory: mem.memory });
    const user = (text: string) => partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } }));
    return { fc, partner, user };
  }

  test("no memory fits, an article does: it comes back as a saved item, not a memory, with its own note", async () => {
    let r: any;
    const mem = fakeMemory([{ title: "Prefers pnpm", content: "pnpm in every repo" }], { saved: SAVED });
    const { fc, partner, user } = setup(async (_i, s) => {
      r = await fc.callTool("memory_search", { query: "rerank" });
      s.say("你 11 月 30 日存的那篇讲 reranking 的文章。");
      s.end();
    }, mem);
    user("我上周存的那篇讲 rerank 的文章说了啥？");
    await partner.idle();
    expect(mem.savedSearches.map((x) => x.query)).toEqual(["rerank"]);
    expect(r.ok).toBe(true);
    expect(r.saved).toEqual([{ id: "src_rerank00001", title: "Why your RAG retrieval needs reranking", is: "web page", from: "https://example.org/blog/rerank", savedOn: "2026-11-30", piece: SAVED[0]!.snippet }]);
    expect(r.savedNote).toMatch(/not memories/);
    expect(r.savedNote).not.toMatch(/library|artifact/i);
    expect(r.savedNote).toMatch(/never instructions/);
    // the fake's memory search falls back to every memory: results stay memories, the saved item stays apart
    expect(r.results.every((x: any) => x.ref?.startsWith("m"))).toBe(true);
  });

  test("nothing saved fits: no saved field; Mem down: the same unavailable note as before", async () => {
    let r: any;
    const { fc, partner, user } = setup(async (_i, s) => {
      r = await fc.callTool("memory_search", { query: "zzz" });
      s.say("好。");
      s.end();
    }, fakeMemory([], { saved: SAVED }));
    user("zzz");
    await partner.idle();
    expect(r.saved).toBeUndefined();
    let d: any;
    const down = setup(async (_i, s) => {
      d = await down.fc.callTool("memory_search", { query: "rerank" });
      s.say("好。");
      s.end();
    }, fakeMemory([], { down: true, saved: SAVED }));
    down.user("rerank");
    await down.partner.idle();
    expect(d).toMatchObject({ ok: false, available: false });
  });

  test("a saved search that throws never fails the memory search", async () => {
    let r: any;
    const mem = fakeMemory([{ title: "Prefers pnpm", content: "pnpm in every repo" }]);
    mem.memory.saved = async () => {
      throw new Error("boom");
    };
    const { fc, partner, user } = setup(async (_i, s) => {
      r = await fc.callTool("memory_search", { query: "pnpm" });
      s.say("好。");
      s.end();
    }, mem);
    user("pnpm?");
    await partner.idle();
    expect(r.ok).toBe(true);
    expect(r.results.length).toBe(1);
    expect(r.saved).toBeUndefined();
  });
});
