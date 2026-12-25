package i18n

import (
	"encoding/json"
	"os"
	"slices"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1159: the web and the Mac say a refusal, its ask and its ways alike.
func TestRefusalWords(t *testing.T) {
	raw, err := os.ReadFile("../../../../packages/protocol/fixtures/refusals.json")
	if err != nil {
		t.Fatal(err)
	}
	type said struct {
		Said, Ask string
		Ways      []string
	}
	var f struct {
		Cases []struct {
			Name    string           `json:"_"`
			Refusal protocol.Refusal `json:"refusal"`
			ZH, EN  said
		}
	}
	if err := json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	if len(f.Cases) < 5 {
		t.Fatalf("only %d cases", len(f.Cases))
	}
	for _, c := range f.Cases {
		for l, want := range map[Lang]said{ZH: c.ZH, EN: c.EN} {
			s := New(l)
			var ways []string
			for _, w := range s.RefusalWays(&c.Refusal) {
				ways = append(ways, w.Label)
			}
			if got := s.Refusal(&c.Refusal); got != want.Said {
				t.Errorf("%s (%s): said %q, want %q", c.Name, l, got, want.Said)
			}
			if got := s.RefusalAsk(&c.Refusal); got != want.Ask {
				t.Errorf("%s (%s): asks %q, want %q", c.Name, l, got, want.Ask)
			}
			if !slices.Equal(ways, want.Ways) {
				t.Errorf("%s (%s): ways %q, want %q", c.Name, l, ways, want.Ways)
			}
		}
	}
}
