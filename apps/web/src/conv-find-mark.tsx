// D838 (#437): a hit's line with exactly the words the home found marked (code point offsets).
import type { ComponentChildren } from "preact";

export function Snippet({ text, marks }: { text: string; marks: [number, number][] }) {
  const cp = [...text];
  const out: ComponentChildren[] = [];
  let at = 0;
  for (const [a, b] of marks) {
    if (a > at) out.push(cp.slice(at, a).join(""));
    out.push(<mark key={`${a}:${b}`}>{cp.slice(a, b).join("")}</mark>);
    at = b;
  }
  if (at < cp.length) out.push(cp.slice(at).join(""));
  return <>{out}</>;
}
