package views

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1013: an app's own Keep (made with it) speaks as the app: no Keep named; a given Keep still names itself.
func TestAppOwnKeepWordsD1013(t *testing.T) {
	app, _ := appsApp(t, i18n.ZH)
	next := time.Now().Add(3 * time.Hour).UTC().Format(time.RFC3339Nano)
	mk := func(own bool, state string) *protocol.AppMeta {
		m := &protocol.AppMeta{ID: "a1", Name: "静安两居", Keep: &protocol.AppTask{ID: "k1", Title: "静安两居", Own: own}, Live: &protocol.AppLive{Kept: &protocol.AppKept{Keep: "k1", Title: "静安两居", State: state, Next: next}}}
		m.Live.Kept.Of.Kind, m.Live.Kept.Of.ID = "keep", "k1"
		return m
	}
	cases := []struct {
		own   bool
		state string
		want  string
	}{
		{true, "running", "正在更新"},
		{true, "failed", "上次没更新成"},
		{true, "paused", "暂停了，先不更新"},
		{false, "running", "「静安两居」正在更新它"},
	}
	for _, c := range cases {
		if got, _ := app.appStateWords(mk(c.own, c.state)); got != c.want {
			t.Errorf("own=%v %s: %q, want %q", c.own, c.state, got, c.want)
		}
	}
	if got, _ := app.appStateWords(mk(true, "resting")); got == "" || got[len(got)-len("再更新"):] != "再更新" {
		t.Errorf("own resting: %q", got)
	}
}
