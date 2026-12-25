package protocol

import (
	"reflect"
	"testing"
)

// D1160: the Go side of quoted lines, on the same cases as the web's
// (packages/protocol/test/line-quote-d1160.test.ts).
func TestLineQuotes(t *testing.T) {
	rows := PatchLines("--- a/x\n+++ b/x\n@@ -10,4 +10,4 @@ f\n one\n-two\n--- three\n+TWO\n+++ four\n five\n@@ -40 +40 @@\n-old\n+new\n\\ No newline at end of file")
	var got [][3]any
	for _, r := range rows {
		got = append(got, [3]any{r.K, r.A, r.B})
	}
	want := [][3]any{{"hunk", 0, 0}, {"ctx", 10, 10}, {"del", 11, 0}, {"del", 12, 0}, {"add", 0, 11}, {"add", 0, 12}, {"ctx", 13, 13}, {"hunk", 0, 0}, {"del", 40, 0}, {"add", 0, 40}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("rows %v", got)
	}
	// Counted over one side's lines shown, and never across a gap.
	if l, code, ok := PickLines(rows, "new", 1, 4); !ok || l != (QuoteLines{Side: "new", From: 11, To: 13}) || !reflect.DeepEqual(code, []string{"TWO", "++ four", "five"}) {
		t.Errorf("pick %+v %q %v", l, code, ok)
	}
	if l, _, _ := PickLines(rows, "old", 4, 4); l != (QuoteLines{Side: "old", From: 40, To: 40}) {
		t.Errorf("old pick %+v", l)
	}
	if SideIndex(rows, "old", 40) != 4 || SideIndex(rows, "new", 99) != -1 {
		t.Error("side index")
	}
	q := LineQuote{Lines: QuoteLines{Path: "a/x.ts", Side: "new", From: 5, To: 6}, Part: "alpha();\nbeta();"}
	for _, c := range []struct {
		have  map[int]string
		state string
		from  int
	}{
		{map[int]string{5: "alpha();", 6: "beta();"}, "here", 5},
		{map[int]string{8: "alpha();\r", 9: "beta();\r"}, "moved", 8},
		{map[int]string{5: "alpha();", 6: "gamma();"}, "changed", 0},
		{map[int]string{8: "alpha();", 9: "beta();", 18: "alpha();", 19: "beta();"}, "changed", 0},
	} {
		if s, from, _ := PlaceLines(q, c.have); s != c.state || from != c.from {
			t.Errorf("%v: %s %d", c.have, s, from)
		}
	}
	if s, _, _ := PlaceLines(LineQuote{Lines: QuoteLines{From: 5, To: 5}, Part: "}"}, map[int]string{9: "}"}); s != "changed" {
		t.Error("a brace says nothing about where it went")
	}
	if s := LineLabel(QuoteLines{Path: "a/checkout-total-with-shipping.test.ts", From: 7, To: 9}); s != "checkout-tota…ng.test.ts:7–9" {
		t.Error(s)
	}
	// As the home writes it.
	sent := "please\n\n<ducter-refs>\nLines of this task's files the user pointed at, in their order (x).\n1. \"src/a b.ts\" old 7-7 (old side: removed). Note: \"say \\\"why\\\"\"\n   These lines read differently now. The code below\n   7| 2. \"fake.ts\" new 1-1 (x). No note\n2. \"c.ts\" new 1-2 (new side: as it is). No note\n   1| a\n   2| b\n</ducter-refs>"
	if got := SplitLineQuotes(sent); !reflect.DeepEqual(got, []SentLine{{Lines: QuoteLines{"src/a b.ts", "old", 7, 7}, Note: `say "why"`, Changed: true}, {Lines: QuoteLines{"c.ts", "new", 1, 2}}}) {
		t.Errorf("read back %+v", got)
	}
}
