import { expect, test } from "bun:test";
import { nameTasks } from "../src/named.ts";

const T: Record<string, string> = { b2jgsyau: "修登录页", "calm-otter-lamp": "Fix the sign-in page", k3m9p2qa: "x".repeat(60) };
const say = (s: string) => nameTasks(s, (id) => T[id]);

test("D1197: a task's id in words a person reads is its title", () => {
  expect(say("请转给开发 b2jgsyau。")).toBe("请转给开发「修登录页」。");
  expect(say("请转给开发b2jgsyau。")).toBe("请转给开发「修登录页」。");
  expect(say("Waiting on `calm-otter-lamp`, then I go on.")).toBe("Waiting on “Fix the sign-in page”, then I go on.");
  expect(say("「修登录页」（b2jgsyau）好了")).toBe("「修登录页」好了");
  expect(say("Fix the sign-in page (task calm-otter-lamp) is done")).toBe("Fix the sign-in page is done");
  expect(say("see k3m9p2qa")).toBe(`see “${"x".repeat(39)}…”`);
});

test("a path, a branch, an address, code and a word that is no task stay", () => {
  for (const s of [
    "~/.ducter/scratch/b2jgsyau/out.md",
    "b2jgsyau/out.md and b2jgsyau.log",
    "ducter/task-calm-otter-lamp",
    "https://example.com/?t=b2jgsyau",
    "[the file](b2jgsyau)",
    "`ducter task b2jgsyau`",
    "```\nb2jgsyau\n```",
    "password-reset and somewhere",
  ]) expect(say(s)).toBe(s);
});
