// D1185: an Auto's lantern. One class per life, the living flame only while on duty and at work, the
// tick only when it ended well; and the layers it is drawn from are files the core serves.
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(join(import.meta.dir, "../src/keep.tsx"), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const serve = readFileSync(join(import.meta.dir, "../../../packages/core/src/web.ts"), "utf8");

test("every layer the lantern draws is in the web's art and served by the core", () => {
  const layers = [...src.matchAll(/app\/art\/(auto_\w+\.webp)/g)].map((m) => m[1]!);
  expect(layers).toEqual(["auto_off.webp", "auto_glow.webp", "auto_flame.webp"]);
  for (const f of layers) {
    expect(existsSync(join(import.meta.dir, "../static/art", f))).toBe(true);
    expect(serve).toContain(f.replace(".webp", ""));
  }
});

test("paused is dim, ended and stopped are out, and reduced motion keeps it still", () => {
  expect(css).toMatch(/\.kp-mark\.paused > \.kp-glow \{ opacity: 0\.\d+; \}/);
  expect(css).toMatch(/\.kp-mark:is\(\.done, \.stopped\) :is\(\.kp-glow, \.kp-flame\) \{ opacity: 0; \}/);
  const still = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("@keyframes kp-rise")));
  expect(still.slice(0, 400)).toMatch(/\.kp-mark :is\(\.kp-glow, \.kp-flame\).*\{ animation: none; \}/);
});
