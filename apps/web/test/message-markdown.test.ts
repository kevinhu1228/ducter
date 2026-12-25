// D1136: a message reads all of Markdown, through the file viewer's own renderer. Before, the
// phone drew messages with a small one of its own: a table came out as rows of bars, a list
// inside a list lost its place, a list from 3 started at 1.
import { describe, expect, test } from "bun:test";
import { fileLinkPath, taskFileLink } from "@ducter/protocol/src/media.ts";
import { plainWords } from "@ducter/protocol/src/reply.ts";
import { markdown, readingWords } from "../src/markdown.ts";

describe("a message's Markdown", () => {
  test("a table is a table, in its own frame, and <br> in a cell breaks the line", () => {
    const h = markdown("| 机器 | 用时 |\n|---|--:|\n| 甲 | 3<br>秒 |");
    expect(h).toContain('<div class="md-table" tabindex="0"><table><thead><tr><th><div class="c">机器</div></th><th style="text-align:right">');
    expect(h).toContain("3<br>秒");
    expect(h).not.toContain("|");
  });
  test("lists keep their nesting and their numbers", () => {
    expect(markdown("3. a\n4. b\n   - c")).toBe('<ol start="3"><li>a</li><li>b<ul><li>c</li></ul></li></ol>');
    expect(markdown("• a\n• b")).toBe("<ul><li>a</li><li>b</li></ul>");
    expect(markdown("```\n• a\n```")).toBe("<pre><code>• a</code></pre>");
  });
  test("quotes, rules, check boxes, heading levels and coloured code", () => {
    expect(markdown("> a\n\n---\n\n## b\n\n- [x] c")).toBe('<blockquote><p>a</p></blockquote><hr><h2>b</h2><ul><li class="md-task done"><span class="md-check on" aria-hidden="true"></span>c</li></ul>');
    expect(markdown("```ts\nconst x = 1;\n```")).toContain('<span class="tk-k">const</span>');
  });
  test("Chinese with no spaces: bold closes after 。, a range is never struck out, an address stops at ，", () => {
    expect(markdown("**五种都行。**下面是判断")).toBe("<p><strong>五种都行。</strong>下面是判断</p>");
    expect(markdown("强调的**“简单”**，会这样")).toBe("<p>强调的<strong>“简单”</strong>，会这样</p>");
    expect(markdown("**A。**后 **B** 完")).toBe("<p><strong>A。</strong>后 <strong>B</strong> 完</p>");
    expect(markdown("约 3~5 天，7~9 天")).toBe("<p>约 3~5 天，7~9 天</p>");
    expect(markdown("看 https://a.b/c，然后。")).toBe('<p>看 <a href="https://a.b/c" target="_blank" rel="noopener noreferrer">https://a.b/c</a>，然后。</p>');
    expect(markdown("(https://a.b/c_(d)).")).toContain('href="https://a.b/c_(d)"');
    expect(markdown("<https://a.b/c>")).toContain('href="https://a.b/c"');
  });
  test("a line that looks like a link's definition isn't swallowed", () => {
    expect(markdown("[WIP]: 还没好")).toContain("还没好");
  });
  test("nothing in it becomes markup or a script's address", () => {
    const h = markdown("| <img src=x onerror=alert(1)> |\n|---|\n| [a](javascript:alert(1)) |\n\n<script>x</script>\n\n<javascript:alert(1)>", "Copy", true);
    expect(h).not.toMatch(/<img|<script|href="javascript|data-path="javascript/);
  });
});

describe("files a task names", () => {
  test("in a task's words a relative path, a sandbox: path, a path with spaces and a picture open in the viewer", () => {
    const t = (s: string) => /data-path="([^"]*)"/.exec(markdown(s, undefined, true))?.[1];
    expect(t("[报告](./a/x.md)")).toBe("./a/x.md");
    expect(t("[x](docs/a.md#L3)")).toBe("docs/a.md");
    expect(t("[x](sandbox:/tmp/p.png)")).toBe("/tmp/p.png");
    expect(t("[x](</tmp/a b.txt>)")).toBe("/tmp/a b.txt");
    expect(t("![图](file:///tmp/p.png)")).toBe("/tmp/p.png");
    expect(t("[x](C:\\Users\\u\\.ducter\\x.md)")).toBe("C:\\Users\\u\\.ducter\\x.md");
    expect(markdown("[x](./a.md)")).toBe("<p>x (./a.md)</p>");
  });
  test("a line after the name isn't part of the path; other schemes and headings aren't files", () => {
    expect(fileLinkPath("/r/a.ts:12")).toBe("/r/a.ts");
    expect(fileLinkPath("/r/a.ts:12:3")).toBe("/r/a.ts");
    expect(taskFileLink("src/a.ts:12")).toBe("src/a.ts");
    for (const no of ["https://a.b/c.md", "mailto:a@b.c", "javascript:a.b", "#x", "/abs.md", "//c.d/x.js", "..", "word", ""]) expect(taskFileLink(no)).toBeUndefined();
  });
});

test("one-line words and Select text drop a table's bars and a link's marks", () => {
  expect(plainWords("结果：\n\n| 机器 | 用时 |\n|---|--:|\n| 甲 | 3 秒 |\n\n> 周五不发")).toBe("结果： 机器 用时 甲 3 秒 周五不发");
  expect(plainWords("- a\n- b")).toBe("a b");
  expect(readingWords("[报告](/tmp/x.md)")).toBe("报告 (/tmp/x.md)");
});
