// D1066: X's public posts as a built-in source on api.fxtwitter.com (FxEmbed): a post, its replies,
// an account and its recent posts, no account and no key. Its timeline answers nothing without
// with_replies=1, so a read may carry fixed query parameters, written in the manifest, never the model's.
import { expect, test } from "bun:test";
import { parseManifestV2 } from "../src/plugins/manifest.ts";
import { readSource, sourceUrl, X_PUBLIC_MANIFEST, type SourceFetch } from "../src/plugins/source.ts";

const x = parseManifestV2(X_PUBLIC_MANIFEST).source!;
const read = (id: string) => x.reads.find((r) => r.id === id)!;

test("the X source reads only api.fxtwitter.com, by GET, with no search", () => {
  expect(x.host).toBe("api.fxtwitter.com");
  expect(x.reads.map((r) => r.id)).toEqual(["post", "replies", "account", "account_posts"]);
  expect(sourceUrl(x, read("post"), { id: "20" })).toEqual({ url: "https://api.fxtwitter.com/2/status/20" });
  expect(sourceUrl(x, read("replies"), { id: "20" })).toEqual({ url: "https://api.fxtwitter.com/2/conversation/20" });
  // A handle can't walk out of its path.
  expect(sourceUrl(x, read("account"), { handle: "../../evil" })).toEqual({ url: "https://api.fxtwitter.com/2/profile/..%2F..%2Fevil" });
});

test("a read's fixed query rides every request, and the model can't add to it or change it", () => {
  expect(sourceUrl(x, read("account_posts"), { handle: "jack" })).toEqual({ url: "https://api.fxtwitter.com/2/profile/jack/statuses?with_replies=1" });
  expect(sourceUrl(x, read("account_posts"), { handle: "jack", with_replies: "0" })).toEqual({ error: "account_posts doesn't take `with_replies`; it takes handle." });
});

test("a manifest's fixed query is plain names and values, never one of its params", () => {
  const bad = (query: unknown) => () =>
    parseManifestV2({ ...X_PUBLIC_MANIFEST, source: { ...X_PUBLIC_MANIFEST.source, reads: [{ id: "p", description: "a post", path: "/2/status/{id}", params: { id: { description: "id", required: true } }, query }] } });
  expect(bad({ id: "1" })).toThrow(/not one of its params/);
  expect(bad({ next: "https://evil.example/" })).toThrow(/plain name with a short plain value/);
  expect(bad(["with_replies"])).toThrow(/at most 8 names/);
});

test("an account's posts keep only a post's own fields", async () => {
  const f: SourceFetch = async () => Response.json({ code: 200, results: [{ id: "1", text: "hi", likes: 3, author: { screen_name: "jack" }, raw_text: { text: "hi" }, embed_card: "x" }], cursor: { bottom: "c" } });
  const r = await readSource(x, "account_posts", { handle: "jack" }, f);
  expect(r).toEqual({ ok: true, data: { code: 200, results: [{ id: "1", text: "hi", likes: 3, author: { screen_name: "jack" } }] } });
  // A dotted field keeps only that part of a nested object.
  const g: SourceFetch = async () => Response.json({ results: [{ id: "2", author: { screen_name: "a", name: "A", description: "a long bio", banner_url: "u" }, quote: { url: "q", text: "t", author: { screen_name: "b", followers: 9 } } }] });
  const r2 = await readSource(x, "account_posts", { handle: "a" }, g);
  expect(r2).toEqual({ ok: true, data: { results: [{ id: "2", author: { screen_name: "a", name: "A" }, quote: { url: "q", text: "t", author: { screen_name: "b" } } }] } });
});
