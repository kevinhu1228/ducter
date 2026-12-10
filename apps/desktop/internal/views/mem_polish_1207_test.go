package views

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// mem-polish-1207: the 想起了 card's 在 Nowledge Mem 里打开 opens the person's own Mem where it
// lives (Cloud's app, the app on the home), never Mem's product page; with no word on where, no link.
func TestRecallCardOpensOwnMem(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, c := range []struct {
			where  string
			url    string
			onHome bool
			shown  bool
		}{{"cloud", memCloudApp, false, true}, {"local", "", true, true}, {"", "", false, false}} {
			app, sent := recallApp(t, lang)
			var opened []string
			app.OpenExternal = func(u string) error { opened = append(opened, u); return nil }
			app.S.Bridge = &protocol.BridgeView{State: "connected", Where: c.where}
			if c.where == "" {
				app.S.Bridge = nil
			}
			tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			app.recall.open = 4
			for i := 0; i < 3; i++ {
				tt.Advance(150 * time.Millisecond)
				tt.Frame()
			}
			label := app.L.T("recall.open")
			if hasText(tt, label) != c.shown {
				t.Fatalf("%s %q: link shown=%v, want %v: %q", lang, c.where, hasText(tt, label), c.shown, tt.Texts())
			}
			if !c.shown {
				continue
			}
			if err := tt.Click(label); err != nil {
				t.Fatal(err)
			}
			tt.Frame()
			for _, u := range opened {
				if u == memSite {
					t.Fatalf("%s %q: opened Mem's product page", lang, c.where)
				}
			}
			if c.url != "" && (len(opened) != 1 || opened[0] != c.url) {
				t.Fatalf("%s %q: opened %q, want %q", lang, c.where, opened, c.url)
			}
			if c.onHome {
				if a, ok := lastSent[protocol.BridgeAction](*sent); !ok || a.T != "bridge_mem_open" || len(opened) != 0 {
					t.Fatalf("%s local: want the home to open the app, got %q in the browser", lang, opened)
				}
			}
		}
	}
}
