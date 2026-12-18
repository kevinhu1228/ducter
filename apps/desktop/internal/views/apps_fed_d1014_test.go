package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1014: an app kept by rounds says it updated when a round last wrote it, never when one only ran.
func TestAppUpdatedAtD1014(t *testing.T) {
	kept := &protocol.AppLive{Kept: &protocol.AppKept{Title: "Flats", State: "resting", Last: "2026-12-12T09:00:00Z"}}
	own := &protocol.AppTask{ID: "k1", Title: "Flats", Own: true}
	cases := []struct {
		name string
		m    protocol.AppMeta
		want string
	}{
		{"written by a round", protocol.AppMeta{Updated: "u", Fed: "2026-12-12T08:00:00Z", Live: kept, Keep: own}, "2026-12-12T08:00:00Z"},
		{"its own Keep ran, nothing written yet", protocol.AppMeta{Updated: "u", Live: kept, Keep: own}, ""},
		{"a given Keep from before", protocol.AppMeta{Updated: "u", Live: kept, Keep: &protocol.AppTask{ID: "k2", Title: "PRs"}}, "2026-12-12T09:00:00Z"},
		{"a plain app", protocol.AppMeta{Updated: "u"}, "u"},
	}
	for _, c := range cases {
		if got := appUpdatedAt(&c.m); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
}
