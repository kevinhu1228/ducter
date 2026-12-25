package protocol

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

// D1160: 引用 / Quote on lines of a change or a file, the Go mirror of
// packages/protocol/src/line-quote.ts: which lines a pick is, where they
// stand now, a chip's label, and a sent message's quotes read back.

// LineQuoteMax is the quoted code, in code points (LINE_QUOTE_MAX).
const LineQuoteMax = 1600

// QuoteLines is a place in a file: a side ("old" | "new") and its lines, 1-based, inclusive.
type QuoteLines struct {
	Path string `json:"path"`
	Side string `json:"side"`
	From int    `json:"from"`
	To   int    `json:"to"`
}

// LineQuote is one place quoted into a task's composer, the code as the person saw it.
type LineQuote struct {
	ID    string     `json:"id"`
	Lines QuoteLines `json:"lines"`
	Part  string     `json:"part"`
	Note  string     `json:"note,omitempty"`
}

// PatchLine is one line of a unified diff with both numbers (0: not on that side).
type PatchLine struct {
	K    string // ctx | add | del | hunk
	A, B int
	Text string
}

var patchHunk = regexp.MustCompile(`^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$`)

// PatchLines reads a unified diff as lines with both numbers. As patchLines.
func PatchLines(patch string) []PatchLine {
	var out []PatchLine
	a, b, olds, news := 0, 0, 0, 0
	n := func(s string) int {
		if s == "" {
			return 1
		}
		v, _ := strconv.Atoi(s)
		return v
	}
	for _, l := range strings.Split(patch, "\n") {
		if olds <= 0 && news <= 0 {
			h := patchHunk.FindStringSubmatch(l)
			if h == nil {
				continue
			}
			a, olds, b, news = n(h[1]), n(h[2]), n(h[3]), n(h[4])
			out = append(out, PatchLine{K: "hunk", Text: strings.TrimSpace(h[5])})
			continue
		}
		switch {
		case strings.HasPrefix(l, "+"):
			out = append(out, PatchLine{K: "add", B: b, Text: l[1:]})
			b, news = b+1, news-1
		case strings.HasPrefix(l, "-"):
			out = append(out, PatchLine{K: "del", A: a, Text: l[1:]})
			a, olds = a+1, olds-1
		case strings.HasPrefix(l, " "):
			out = append(out, PatchLine{K: "ctx", A: a, B: b, Text: l[1:]})
			a, b, olds, news = a+1, b+1, olds-1, news-1
		}
	}
	return out
}

// PickLines is the lines first..last of one side's text as the diff holds
// it (counted from 0 over that side's lines shown), kept within the hunk of
// the first; ok is false where there are none.
func PickLines(rows []PatchLine, side string, first, last int) (l QuoteLines, code []string, ok bool) {
	i, gap := -1, false
	for _, r := range rows {
		n := r.B
		if side == "old" {
			n = r.A
		}
		if r.K == "hunk" {
			gap = ok
			continue
		}
		if n == 0 {
			continue
		}
		i++
		if i < first || i > last {
			continue
		}
		if gap {
			break
		}
		if !ok {
			l, ok = QuoteLines{Side: side, From: n}, true
		}
		l.To = n
		code = append(code, r.Text)
	}
	return l, code, ok
}

// SideIndex is where line n of a side stands among that side's lines shown, or -1.
func SideIndex(rows []PatchLine, side string, n int) int {
	i := -1
	for _, r := range rows {
		at := r.B
		if side == "old" {
			at = r.A
		}
		if r.K == "hunk" || at == 0 {
			continue
		}
		i++
		if at == n {
			return i
		}
	}
	return -1
}

// LinePart is whole lines of code, as many as fit. As linePart.
func LinePart(code []string) string {
	var out []string
	left := LineQuoteMax
	for _, l := range code {
		n := utf8.RuneCountInString(l)
		if len(out) > 0 {
			n++
		}
		if n > left {
			if len(out) == 0 {
				out = append(out, string([]rune(l)[:left]))
			}
			break
		}
		out = append(out, l)
		left -= n
	}
	return strings.Join(out, "\n")
}

// PlaceLines is where quoted lines stand in a side's text now: "here",
// "moved" (with the new numbers) or "changed". As placeLines.
func PlaceLines(q LineQuote, have map[int]string) (state string, from, to int) {
	want := strings.Split(q.Part, "\n")
	letters := 0
	for i := range want {
		want[i] = strings.TrimSuffix(want[i], "\r")
		for _, r := range want[i] {
			if unicode.IsLetter(r) || unicode.IsNumber(r) {
				letters++
			}
		}
	}
	cut := len(want) == 1 && utf8.RuneCountInString(want[0]) >= LineQuoteMax
	same := func(at int) bool {
		for i, w := range want {
			l, ok := have[at+i]
			l = strings.TrimSuffix(l, "\r")
			if !ok || l != w && !(cut && strings.HasPrefix(l, w)) {
				return false
			}
		}
		return true
	}
	if same(q.Lines.From) {
		return "here", q.Lines.From, q.Lines.To
	}
	if letters < 3 {
		return "changed", 0, 0
	}
	at, n := 0, 0
	for k := range have {
		if same(k) {
			at = k
			n++
		}
	}
	if n != 1 {
		return "changed", 0, 0
	}
	return "moved", at, at + q.Lines.To - q.Lines.From
}

// LineLabel is a chip's label: the file's own name (a long one cut in its middle) and the lines. As lineLabel.
func LineLabel(l QuoteLines) string {
	name := []rune(l.Path[strings.LastIndex(l.Path, "/")+1:])
	if len(name) > 24 {
		name = append(append(append([]rune{}, name[:13]...), '…'), name[len(name)-10:]...)
	}
	s := string(name) + ":" + strconv.Itoa(l.From)
	if l.To != l.From {
		s += "–" + strconv.Itoa(l.To)
	}
	return s
}

// SentLine is one quoted place read back from a sent message.
type SentLine struct {
	Lines   QuoteLines `json:"lines"`
	Note    string     `json:"note,omitempty"`
	Changed bool       `json:"changed,omitempty"`
}

const lineFenceHead = "<ducter-refs>\nLines of this task's files the user pointed at, in their order"

var sentLineHead = regexp.MustCompile(`(?m)^\d+\. ("(?:[^"\\\n]|\\.)*") (old|new) (\d+)-(\d+) \([^)\n]*\)\. (?:Note: ("(?:[^"\\\n]|\\.)*")|No note)(\n {3}These lines read differently now)?`)

// SplitLineQuotes reads a sent message's line quotes back from its text. As splitLineQuotes.
func SplitLineQuotes(sent string) []SentLine {
	at := strings.LastIndex(sent, lineFenceHead)
	if at < 0 {
		return nil
	}
	var out []SentLine
	for _, m := range sentLineHead.FindAllStringSubmatch(sent[at:], -1) {
		var s SentLine
		if json.Unmarshal([]byte(m[1]), &s.Lines.Path) != nil || m[5] != "" && json.Unmarshal([]byte(m[5]), &s.Note) != nil {
			continue
		}
		s.Lines.Side = m[2]
		s.Lines.From, _ = strconv.Atoi(m[3])
		s.Lines.To, _ = strconv.Atoi(m[4])
		s.Changed = m[6] != ""
		out = append(out, s)
	}
	return out
}
