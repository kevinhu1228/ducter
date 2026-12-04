package protocol

import (
	"encoding/json"
	"reflect"
	"testing"
)

// D831 (design/auto-as-code.md §5.5): a bound Auto's page carries how it
// stands against its file with the TS contract's JSON names
// (packages/protocol/src/auto.ts, AutoStanding), and the app decodes every
// kind the home sends.
func TestKeepSpecStanding(t *testing.T) {
	for _, c := range []struct {
		in   string
		want AutoStanding
	}{
		{`{"kind":"asWritten"}`, AutoStanding{Kind: "asWritten"}},
		{`{"kind":"changedHere","pr":12,"fields":["a-day"]}`, AutoStanding{Kind: "changedHere", PR: 12, Fields: []string{"a-day"}}},
		{`{"kind":"keptAfterClose","pr":12,"fields":["speaks"]}`, AutoStanding{Kind: "keptAfterClose", PR: 12, Fields: []string{"speaks"}}},
		{`{"kind":"foreign","pr":12}`, AutoStanding{Kind: "foreign", PR: 12}},
		{`{"kind":"fileNewer","waits":"go","commit":"4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c"}`, AutoStanding{Kind: "fileNewer", Waits: "go", Commit: "4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c"}},
		{`{"kind":"bothChanged","fields":["every","a-day"]}`, AutoStanding{Kind: "bothChanged", Fields: []string{"every", "a-day"}}},
		{`{"kind":"unreadable","commit":"abc1234","line":7,"error":"bad when"}`, AutoStanding{Kind: "unreadable", Commit: "abc1234", Line: 7, Error: "bad when"}},
		{`{"kind":"paused","why":"fileDeleted","commit":"c71d0e5f2a3b4c5d6e7f8091a2b3c4d5e6f70812"}`, AutoStanding{Kind: "paused", Why: "fileDeleted", Commit: "c71d0e5f2a3b4c5d6e7f8091a2b3c4d5e6f70812"}},
		{`{"kind":"moving","to":"wey-gu/hel"}`, AutoStanding{Kind: "moving", To: "wey-gu/hel"}},
		{`{"kind":"quiet","days":7}`, AutoStanding{Kind: "quiet", Days: 7}},
		{`{"kind":"ended"}`, AutoStanding{Kind: "ended"}},
	} {
		var f KeepSpecFact
		if err := json.Unmarshal([]byte(`{"repo":"nowledge-co/mem","path":"auto/pr-babysitter.md","url":"https://github.com/nowledge-co/mem/blob/abc/auto/pr-babysitter.md","standing":`+c.in+`}`), &f); err != nil {
			t.Fatalf("%s: %v", c.in, err)
		}
		if f.Standing == nil || !reflect.DeepEqual(*f.Standing, c.want) {
			t.Errorf("%s decoded as %+v", c.in, f.Standing)
		}
	}
	// The words round-trip with the TS names, and no standing is omitted.
	b, _ := json.Marshal(KeepSpecFact{Repo: "nowledge-co/mem", Path: "auto/pr-babysitter.md", URL: "https://github.com/nowledge-co/mem/blob/9f3c2a1/auto/pr-babysitter.md", Standing: &AutoStanding{Kind: "changedHere", PR: 12, Fields: []string{"a-day"}}})
	const want = `{"repo":"nowledge-co/mem","path":"auto/pr-babysitter.md","url":"https://github.com/nowledge-co/mem/blob/9f3c2a1/auto/pr-babysitter.md","standing":{"kind":"changedHere","pr":12,"fields":["a-day"]}}`
	if string(b) != want {
		t.Errorf("marshal:\n%s\n%s", b, want)
	}
	b, _ = json.Marshal(KeepSpecFact{Repo: "nowledge-co/mem", Path: "auto/pr-babysitter.md", URL: "u"})
	if string(b) != `{"repo":"nowledge-co/mem","path":"auto/pr-babysitter.md","url":"u"}` {
		t.Errorf("without standing: %s", b)
	}
}
