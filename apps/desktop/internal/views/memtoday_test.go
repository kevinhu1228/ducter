package views

import (
	"fmt"
	"image"
	"os"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING-WMSECTION: Ducter's few lines in the person's Working Memory,
// opt-in, after D822's switch. The web's twin: memory.tsx MemTodayRow.

// The switch: off by default with its line; a tap sends memToday and the
// partner's word follows; an nmem without `working-memory patch` draws it
// held off with the line saying to update Nowledge Mem, and a tap sends nothing.
func TestMemTodayRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent := memApp(t, lang, "on")
		L := app.L
		app.openTab(TabMemory)
		tt := ui.NewTesterWith(app.View, 1150, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if !hasText(tt, L.T("memtoday.row")) || !hasText(tt, L.T("memtoday.row.line")) {
			t.Fatalf("%s: no row: %q", lang, tt.Texts())
		}
		if app.S.Settings.MemToday {
			t.Fatalf("%s: on by default", lang)
		}
		todayPatches := func() []protocol.SettingsPatch {
			var out []protocol.SettingsPatch
			for _, p := range memTalkPatches(sent) {
				if p.MemToday != nil {
					out = append(out, p)
				}
			}
			return out
		}
		*sent = nil
		clickRowSwitch(tt, L.T("memtoday.row"), L.T("memtoday.row.line"), func() bool { return len(todayPatches()) > 0 })
		ps := todayPatches()
		if len(ps) != 1 || !*ps[0].MemToday {
			t.Fatalf("%s: the switch sent %#v", lang, ps)
		}
		if !hasText(tt, L.T("said.memtoday.on")) {
			t.Fatalf("%s: no word after turning it on: %q", lang, tt.Texts())
		}

		// Held off: an nmem without `working-memory patch`.
		app2, sent2 := memApp(t, lang, "on")
		app2.S.Mem.Today = &protocol.MemToday{Cant: "old_nmem"}
		app2.openTab(TabMemory)
		tt2 := ui.NewTesterWith(app2.View, 1150, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt2.Frame()
		tt2.Frame()
		if !hasText(tt2, L.T("memtoday.cant")) || hasText(tt2, L.T("memtoday.row.line")) {
			t.Fatalf("%s: the held line: %q", lang, tt2.Texts())
		}
		*sent2 = nil
		a, _ := tt2.Find(L.T("memtoday.row"))
		for x := float32(1140); x > a.X+a.W; x -= 8 {
			tt2.ClickAt(x, a.Y+a.H)
			tt2.Frame()
		}
		for _, p := range memTalkPatches(sent2) {
			if p.MemToday != nil {
				t.Fatalf("%s: a held switch sent %#v", lang, p)
			}
		}
	}
}

// Shots: DUCTER_MEMTODAY_SHOTS=<dir> go test ./internal/views -run TestMemTodayShots
func TestMemTodayShots(t *testing.T) {
	dir := os.Getenv("DUCTER_MEMTODAY_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_MEMTODAY_SHOTS not set")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			for _, w := range []int{1000, 1150} {
				for _, state := range []string{"off", "on", "held"} {
					app, _ := memApp(t, lang, "on")
					L := app.L
					app.S.Settings.MemToday = state == "on"
					if state == "held" {
						app.S.Mem.Today = &protocol.MemToday{Cant: "old_nmem"}
					}
					app.Local.SetAppearance(mode)
					app.openTab(TabMemory)
					tt := ui.NewTesterWith(app.View, w, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.Frame()
					tt.Frame()
					if state == "on" {
						app.say("memtoday", L.T("said.memtoday.on"))
						tt.Frame()
					}
					img := tt.Image()
					r, ok := tt.Find(L.T("memtalk.row"))
					if !ok {
						t.Fatalf("%s: no D822 row", lang)
					}
					name := fmt.Sprintf("mac-memory-%s-%d-%s-%s", state, w, lang, mode)
					y0 := max(0, int((r.Y-260)*2))
					d596Write(t, dir, name+"-2x", img.SubImage(image.Rect(0, y0, w*2, min(img.Bounds().Max.Y, int((r.Y+520)*2)))))
					d596Write(t, dir, name+"-crop-2x", img.SubImage(image.Rect(int((r.X-40)*2), int((r.Y-24)*2), img.Bounds().Max.X, min(img.Bounds().Max.Y, int((r.Y+260)*2)))))
				}
			}
		}
	}
}
