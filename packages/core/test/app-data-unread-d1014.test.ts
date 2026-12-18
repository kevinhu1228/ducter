// D1014: a round that writes keys its app never reads hears which keys the app shows.
import { expect, test } from "bun:test";
import { appReadKeys, unreadKeys } from "../src/app-fill.ts";

const app = `<script>const homes = ducter.get("homes") || []; const at = ducter.get('checkedAt'); ducter.get("homes");</script>`;

test("an app's named reads, once each, in order", () => {
  expect(appReadKeys(app)).toEqual(["homes", "checkedAt"]);
  expect(appReadKeys(undefined)).toEqual([]);
});

test("a written key the app never reads is named, with the keys it does read", () => {
  expect(unreadKeys(app, ["listings", "checkedAt"])).toEqual({ unread: ["listings"], reads: ["homes", "checkedAt"] });
  expect(unreadKeys(app, ["homes"]).unread).toEqual([]);
});

test("an app that reads all its data, or reads nothing by name, never flags a key", () => {
  expect(unreadKeys(`${app}<script>for (const k in ducter.all()) {}</script>`, ["listings"]).unread).toEqual([]);
  expect(unreadKeys("<p>static</p>", ["listings"]).unread).toEqual([]);
});
