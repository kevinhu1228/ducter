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
	// Near is the line right before and right after them, as shown.
	Near *LineNear `json:"near,omitempty"`
}

// LineNear is a quote's neighbours; nil where there is none (a gap, the file's edge).
type LineNear struct {
	Before *string `json:"before,omitempty"`
	After  *string `json:"after,omitempty"`
}

// nearMax is how much of a neighbour is kept (NEAR_MAX).
const nearMax = 200

func nearPart(s string) string {
	r := []rune(strings.TrimSuffix(s, "\r"))
	return string(r[:min(len(r), nearMax)])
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
func PickLines(rows []PatchLine, side string, first, last int) (l QuoteLines, code []string, near *LineNear, ok bool) {
	near = &LineNear{}
	var before *string
	i, gap := -1, false
	for _, r := range rows {
		n := r.B
		if side == "old" {
			n = r.A
		}
		if r.K == "hunk" {
			gap, before = ok, nil
			continue
		}
		if n == 0 {
			continue
		}
		if gap {
			break
		}
		i++
		text := nearPart(r.Text)
		if i > last {
			if ok {
				near.After = &text
			}
			break
		}
		if i < first {
			before = &text
			continue
		}
		if !ok {
			l, ok = QuoteLines{Side: side, From: n}, true
			near.Before = before
		}
		l.To = n
		code = append(code, r.Text)
	}
	return l, code, near, ok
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

func lettersIn(s string) (n int) {
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			n++
		}
	}
	return n
}

// PlaceLines is where quoted lines stand in a side's text now: "here",
// "moved" (with the new numbers) or "changed". As placeLines.
func PlaceLines(q LineQuote, have map[int]string) (state string, from, to int) {
	want := strings.Split(q.Part, "\n")
	letters := 0
	for i := range want {
		want[i] = strings.TrimSuffix(want[i], "\r")
		letters += lettersIn(want[i])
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
	span := q.Lines.To - q.Lines.From
	beside := func(n int, w *string) bool {
		l, ok := have[n]
		return w == nil || !ok || nearPart(l) == *w
	}
	near := q.Near
	if near == nil {
		near = &LineNear{}
	}
	at, n, all, once, here := 0, 0, 0, 0, false
	for k := range have {
		if !same(k) {
			continue
		}
		all++
		once = k
		if beside(k-1, near.Before) && beside(k+span+1, near.After) {
			here = here || k == q.Lines.From
			at = k
			n++
		}
	}
	if all == 1 {
		// Found once: one neighbour that still stands is enough, if it is
		// more than a brace (its twin, left alone, has those too). Both are needed only to tell twins apart.
		stood, vouched := true, false
		for i, w := range map[int]*string{once - 1: near.Before, once + span + 1: near.After} {
			if _, ok := have[i]; ok && w != nil {
				ok := beside(i, w)
				stood = stood && ok
				vouched = vouched || ok && lettersIn(*w) >= 3
			}
		}
		at, n, here = once, 1, once == q.Lines.From
		if !stood && !vouched {
			return "changed", 0, 0
		}
	}
	if here && (q.Near != nil || all == 1) {
		return "here", q.Lines.From, q.Lines.To
	}
	if letters < 3 || n != 1 || at == q.Lines.From {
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
