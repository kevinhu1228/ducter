// D1136: Markdown, read one way everywhere. One GFM parser (marked) and one escape-first renderer,
// so raw HTML shows as the text it is and nothing in a message or a file becomes markup. It wears
// two dresses:
// - a document (D239): a file a task made, read in the viewer, with its front matter; markdownDoc
//   below;
// - a message: the partner's words, a task's words, a result (markdown.ts): Copy on a code block,
//   and in a task's words a relative path is a file of that task.
// D356 file links open Ducter's viewer, D567 wide tables scroll on their own, pictures show as
// words (the page loads nothing from elsewhere under CSP), code is coloured by hl.ts.
import { Marked, type RendererObject, type TokenizerObject, type Tokens } from "marked";
import { fileLinkName, fileLinkPath, taskFileLink } from "@ducter/protocol/src/media.ts";
import { escHtml, hlLines } from "./hl.ts";

const esc = (s: string) => escHtml(s).replace(/"/g, "&quot;");

/** How a text is drawn: a document unless `message`. */
export interface Dress {
  message?: boolean;
  /** The word for 拷贝 / Copy: a fenced block carries its own button. */
  copy?: string;
  /** A task's words: a relative path names a file in its folder. */
  task?: boolean;
}

/** The drawn copy mark (two sheets), never a text glyph. */
export const COPY_GLYPH =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="11" height="12" rx="3"/><path d="M5 15V7a3 3 0 0 1 3-3h7"/></svg>';

// ---------- what GFM alone reads wrong in the words agents write ----------

/** A Chinese, Japanese or Korean character or its punctuation, curly quotes included. */
const CJK = /[\u2018-\u201f\u3000-\u303f\uff00-\uffef\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const cjk = (c: string | undefined) => !!c && CJK.test(c);

const tokenizer: TokenizerObject = {
  // Next to Chinese, punctuation doesn't keep ** or * from opening or closing: **结论。**后文 is
  // written with no space, and CommonMark alone would leave the asterisks (the Mac's rule too).
  emStrong(src, masked, prev = "") {
    const n = /^\*{1,2}(?!\*)/.exec(src)?.[0].length;
    if (!n || /^\s/.test(src.slice(n))) return false;
    const m = masked.slice(-src.length);
    for (const run of m.slice(n).matchAll(/\*+/g)) {
      const at = n + run.index;
      if (run[0].length !== n) {
        if (n === 2 && run[0].length === 1) continue;
        return false;
      }
      if (/\s/.test(src[at - 1]!)) continue;
      const text = src.slice(n, at);
      if (![prev, text[0], text.at(-1), src[at + n]].some(cjk)) return false;
      return { type: n === 2 ? "strong" : "em", raw: src.slice(0, at + n), text, tokens: this.lexer.inlineTokens(text) } as Tokens.Strong | Tokens.Em;
    }
    return false;
  },
  // Struck out is ~~two tildes~~. One is a range: 3~5 天，7~9 天.
  del(src) {
    const m = /^~~(?=[^\s~])([^\n]*?[^\s~])~~(?!~)/.exec(src);
    return m ? { type: "del", raw: m[0], text: m[1]!, tokens: this.lexer.inlineTokens(m[1]!) } : undefined;
  },
  // A bare address ends at a space or a Chinese mark, and never takes the sentence's own stop.
  url(src) {
    let u = /^https?:\/\/[^\s<>"\u2018-\u201f\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]+/i.exec(src)?.[0];
    if (!u) return undefined;
    for (let was = ""; was !== u; ) {
      was = u;
      u = u.replace(/[.,;:!?*_~']+$/, "");
      if (u.endsWith(")") && u.split(")").length > u.split("(").length) u = u.slice(0, -1);
    }
    return { type: "link", raw: u, text: u, href: u, tokens: [{ type: "text", raw: u, text: u, escaped: false }] } as unknown as Tokens.Link;
  },
};

/** Agents also write lists with a drawn bullet; outside code it is a list's. */
function bullets(src: string): string {
  if (!src.includes("\u2022")) return src;
  let fence = false;
  return src
    .split("\n")
    .map((l) => {
      if (/^\s*(```|~~~)/.test(l)) fence = !fence;
      return fence ? l : l.replace(/^(\s*)\u2022\s+/, "$1- ");
    })
    .join("\n");
}

/** A link's address as written: Markdown's escapes would eat a Windows path's separators (C:\\Users\\.x). */
function hrefOf(t: { href: string; raw: string }): string {
  const w = /\]\(\s*<?((?:[A-Za-z]:|~)?\\[^>)\n]*)/.exec(t.raw)?.[1]?.trim();
  return w ?? t.href;
}

const fenceLang = (info: string) => {
  const w = info.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const alias: Record<string, string> = {
    typescript: "ts",
    javascript: "js",
    golang: "go",
    python: "py",
    rust: "rs",
    ruby: "rb",
    bash: "sh",
    shell: "sh",
    console: "sh",
    zsh: "sh",
    yml: "yaml",
    markdown: "md",
    html: "html",
    json: "json",
  };
  return alias[w] ?? w;
};

const plainCell = (c: string) => c.replace(/[*_`~]/g, "").trim();

const rendererFor = (d: Dress): RendererObject => ({
  space: () => "",
  heading({ tokens, depth }: Tokens.Heading) {
    return `<h${depth}>${this.parser.parseInline(tokens)}</h${depth}>`;
  },
  paragraph({ tokens }: Tokens.Paragraph) {
    return `<p>${this.parser.parseInline(tokens)}</p>`;
  },
  blockquote({ tokens }: Tokens.Blockquote) {
    return `<blockquote>${this.parser.parse(tokens)}</blockquote>`;
  },
  hr: () => "<hr>",
  br: () => "<br>",
  strong({ tokens }: Tokens.Strong) {
    return `<strong>${this.parser.parseInline(tokens)}</strong>`;
  },
  em({ tokens }: Tokens.Em) {
    return `<em>${this.parser.parseInline(tokens)}</em>`;
  },
  del({ tokens }: Tokens.Del) {
    return `<del>${this.parser.parseInline(tokens)}</del>`;
  },
  codespan({ text }: Tokens.Codespan) {
    const c = esc(text);
    return text.length > 28 ? `<code class="long">${c}</code>` : `<code>${c}</code>`;
  },
  code({ text, lang }: Tokens.Code) {
    const l = fenceLang(lang ?? "");
    if (l === "mermaid") {
      return `<div class="md-mermaid" data-mermaid="1"><pre class="md-code md-mermaid-src" data-lang="mermaid"><code>${escHtml(text)}</code></pre></div>`;
    }
    const html = l ? hlLines(text, `x.${l}`) : text.split("\n").map(escHtml);
    if (d.message) {
      const pre = `<pre><code>${html.join("\n")}</code></pre>`;
      return d.copy ? `<div class="codeblock">${pre}<button type="button" class="code-copy" data-copy-code aria-label="${esc(d.copy)}">${COPY_GLYPH}<span>${esc(d.copy)}</span></button></div>` : pre;
    }
    return `<pre class="md-code"${l ? ` data-lang="${esc(l)}"` : ""}><code>${html.join("\n")}</code></pre>`;
  },
  html(token: Tokens.HTML | Tokens.Tag) {
    if ("block" in token && token.block) {
      const trimmed = token.text.trim();
      return trimmed ? `<p>${escHtml(trimmed).replace(/\n/g, "<br>")}</p>` : "";
    }
    // A line break in a table's cell is written <br>; it is the one tag that is itself.
    return /^<br\s*\/?>$/i.test(token.text) ? "<br>" : escHtml(token.text);
  },
  // `[label]: words` on a line of its own reads as a link's definition: shown when it isn't one.
  def({ raw, href }: Tokens.Def) {
    return /^([a-z][a-z0-9+.-]*:|[/.#~])/i.test(href) ? "" : `<p>${escHtml(raw.trim())}</p>`;
  },
  image(token: Tokens.Image) {
    if (d.message) {
      // A picture a task names is a file of its computer: its words open it in the viewer.
      const href = hrefOf(token);
      const file = fileLinkPath(href) ?? (d.task ? taskFileLink(href) : undefined);
      if (file) return fileA(file, escHtml(token.text || fileLinkName(file)));
      if (/^https?:\/\/\S+$/i.test(href)) return webA(href, escHtml(token.text || href));
    }
    return token.text ? `<span class="md-pic">${escHtml(token.text)}</span>` : "";
  },
  link(token: Tokens.Link) {
    const { text, tokens, autolink } = token;
    const href = hrefOf(token);
    const body = this.parser.parseInline(tokens);
    if (/^https?:\/\/\S+$/i.test(href)) {
      return webA(href, body);
    }
    // D356: a link to a file on the home or a worker opens in Ducter's own viewer.
    const file = fileLinkPath(href) ?? (d.task ? taskFileLink(href) : undefined);
    if (file) return fileA(file, body);
    // An address Ducter doesn't open (another scheme, a relative name with no folder to look in):
    // its words, then the address, never a link and never the raw marks.
    return autolink || text === href ? escHtml(text) : `${body} (${escHtml(href)})`;
  },
  list(token: Tokens.List) {
    const tag = token.ordered ? "ol" : "ul";
    const start = token.ordered && token.start !== 1 && token.start !== "" ? ` start="${esc(String(token.start))}"` : "";
    return `<${tag}${start}>${token.items.map((it) => this.listitem(it)).join("")}</${tag}>`;
  },
  listitem(item: Tokens.ListItem) {
    const inner = this.parser.parse(item.tokens);
    if (item.task) {
      const box = `<span class="md-check${item.checked ? " on" : ""}" aria-hidden="true"></span>`;
      const body = inner.startsWith("<p>") ? `<p>${box}${inner.slice(3)}` : `${box}${inner}`;
      return `<li class="md-task${item.checked ? " done" : ""}">${body}</li>`;
    }
    return `<li>${inner}</li>`;
  },
  checkbox: () => "",
  table(token: Tokens.Table) {
    // D567: each cell's words in a box as wide as they need, up to a sensible measure, so a wide
    // table scrolls on its own rather than crushing its columns; the first column stays while
    // the rest scroll when it names the rows (words, not numbers).
    const key =
      token.header.length > 2 &&
      token.rows.length > 1 &&
      token.rows.every((r) => plainCell(r[0]?.text ?? "") && !/^[-+]?[\d.,%$€¥£\s/]+$/.test(plainCell(r[0]?.text ?? "")));
    const cell = (tag: "th" | "td", c: Tokens.TableCell) => {
      const a = c.align === "center" || c.align === "right" ? ` style="text-align:${c.align}"` : "";
      return `<${tag}${a}><div class="c">${this.parser.parseInline(c.tokens)}</div></${tag}>`;
    };
    const head = token.header.map((c) => cell("th", c)).join("");
    const body = token.rows.map((r) => `<tr>${r.map((c) => cell("td", c)).join("")}</tr>`).join("");
    return `<div class="md-table${key ? " key" : ""}" tabindex="0"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  },
  text(token: Tokens.Text | Tokens.Escape) {
    return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escHtml(token.text);
  },
});

/** A web page's link, and a file's (fileview.tsx listens for a click on data-path). */
const webA = (href: string, body: string) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
const fileA = (path: string, body: string) => `<a href="#" class="file-link" data-path="${esc(path)}" title="${esc(path)}">${body}</a>`;

const parsers = new Map<string, Marked>();
/** Markdown as HTML in a dress, everything escaped. */
export function renderMd(src: string, d: Dress = {}): string {
  const key = `${d.message ? 1 : 0}${d.task ? 1 : 0}${d.copy ?? ""}`;
  let md = parsers.get(key);
  if (!md) parsers.set(key, (md = new Marked({ gfm: true, breaks: true, renderer: rendererFor(d), tokenizer })));
  return md.parse(bullets(src.replace(/\r\n?/g, "\n").replace(/\u0000/g, ""))) as string;
}

/** A Markdown file as HTML, everything escaped. */
export function markdownDoc(src: string): string {
  const norm = src.replace(/\r\n?/g, "\n");
  let body = norm;
  let front = "";
  // Front matter: shown as itself, quietly, above the document.
  const lines = norm.split("\n");
  if (lines[0]?.trim() === "---") {
    const end = lines.indexOf("---", 1);
    if (end > 0) {
      front = `<pre class="md-front"><code>${lines.slice(1, end).map(escHtml).join("\n")}</code></pre>`;
      body = lines.slice(end + 1).join("\n");
    }
  }
  return front + renderMd(body);
}
