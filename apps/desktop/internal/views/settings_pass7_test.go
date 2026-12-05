package views

import (
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING-S7: 再看一遍欢迎 / Watch the welcome again is found in About's Help, beside the docs, and
// Look and sound's Sound group no longer says it (its row's own button plays the sound: 试听 / Play).
func TestWelcomeAgainLivesInAbout(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lg)
		app.PlayTitle = func() TitleSound { return nil }
		app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{}})
		welcome := app.L.T("settings.about.title_replay")
		if app.L.T("settings.sound.play") == welcome {
			t.Fatalf("%s: the sound's button says %q, the welcome's words", lg, welcome)
		}
		app.openTab(TabLook)
		tt := ui.NewTesterWith(app.View, 1180, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		if hasText(tt, welcome) {
			t.Errorf("%s: Look and sound still says %q: %q", lg, welcome, tt.Texts())
		}
		if !hasText(tt, app.L.T("settings.sound.play")) {
			t.Errorf("%s: the sound row has no %q: %q", lg, app.L.T("settings.sound.play"), tt.Texts())
		}
		app.openTab(TabAbout)
		tt = ui.NewTesterWith(app.View, 1180, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		if !hasText(tt, welcome) {
			t.Errorf("%s: About has no %q: %q", lg, welcome, tt.Texts())
		}
	}
}
