// A message's Markdown: the partner's words, a task's, a result's. The parser and the renderer are
// the file viewer's (markdown-doc.ts, D1136), in a message's dress; everything is escaped.
import { COPY_GLYPH, renderMd } from "./markdown-doc.ts";

export { COPY_GLYPH };

// Every render of the conversation turns each message into HTML; a message's text doesn't change,
// so each is turned once (D209: a long conversation re-rendered on every frame from the home).
// D254: given `copy` (the word for 拷贝 / Copy), a fenced block carries its own Copy button; a
// listener in conv-copy.ts copies the block's text. Without it a block is plain (the tests' form).
const memo = new Map<string, string>();
// D1136: `task`: a task's own words, where a relative path names a file in its folder.
export function markdown(src: string, copy?: string, task?: boolean): string {
  const key = `${task ? 1 : 0}${copy ?? ""}\u0001${src}`;
  let html = memo.get(key);
  if (html === undefined) {
    html = renderMd(src, { message: true, ...(copy ? { copy } : {}), ...(task ? { task } : {}) });
    if (memo.size >= 2000) memo.delete(memo.keys().next().value!);
    memo.set(key, html);
  }
  return html;
}

/**
 * A message's words to read and pick a part from (选择文字 / Select text, D254): without the marks
 * that only style them (bold, italic, headings) or the fences, a link as "words (address)". The
 * clipboard takes the Markdown as written instead (D492, conv-copy.ts copyMessage).
 */
export function readingWords(src: string): string {
  const out: string[] = [];
  let fenced = false;
  for (const line of src.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) {
      out.push(line);
      continue;
    }
    out.push(
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/^(\s*)[*•]\s+/, "$1- ")
        .replace(/!?\[([^\]\n]+)\]\(<?([^)>\n]+)>?\)/g, (_m, t: string, u: string) => (t === u ? u : `${t} (${u})`))
        .replace(/\*\*([^*\n]+)\*\*/g, "$1")
        .replace(/(^|[^*\w])\*([^*\n]+)\*(?=[^*\w]|$)/g, "$1$2"),
    );
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
