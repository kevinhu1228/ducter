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

// D969, D1022: 小判断交给 / Quick calls go to in Settings › 伙伴 › 更多. The web's twin:
// packages/core/test/mention-read.test.ts (the home) and channels.tsx DecideRows.

func decideApp(t *testing.T, lang i18n.Lang, d *protocol.DecideSettings, h int) (*App, *[]any, *ui.Tester) {
	app, sent := iaApp(t, lang)
	f := settingsFrame()
	f.Settings.Decide = d
	app.Receive(f)
	app.Receive(readyFrame())
	app.openTab(TabPartner)
	app.open = map[string]bool{"more:decide": true}
	tt := ui.NewTesterWith(app.View, 1150, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	return app, sent, tt
}

func decidePatches(sent *[]any) []*protocol.DecidePatch {
	var out []*protocol.DecidePatch
	for _, p := range memTalkPatches(sent) {
		if p.Decide != nil {
			out = append(out, p.Decide)
		}
	}
	return out
}

func TestDecideGroup(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		// Not offered (no chat app linked, one partner): nothing at all.
		_, _, tt := decideApp(t, lang, nil, 3200)
		if hasText(tt, L.T("decide.row")) {
			t.Fatalf("%s: drawn while not offered", lang)
		}
		// Closed, it says where quick calls go.
		closed, _, _ := decideApp(t, lang, &protocol.DecideSettings{Offered: true, Key: true, Jev: true}, 3200)
		closed.open = map[string]bool{}
		ct := ui.NewTesterWith(closed.View, 1150, 3200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		ct.Frame()
		ct.Frame()
		if !hasText(ct, L.T("decide.pick.jev")) || hasText(ct, L.T("decide.line")) {
			t.Fatalf("%s: the closed row doesn't say Jev: %q", lang, ct.Texts())
		}
		// Offered, no key: the row says where calls go, the key field waits; no choice yet.
		app, sent, tt := decideApp(t, lang, &protocol.DecideSettings{Offered: true}, 3200)
		for _, w := range []string{L.T("decide.row"), L.T("decide.nokey"), L.T("decide.key"), L.T("decide.key.kept")} {
			if !hasText(tt, w) {
				t.Fatalf("%s: no %q in %q", lang, w, tt.Texts())
			}
		}
		if hasText(tt, L.T("decide.pick.jev")) {
			t.Fatalf("%s: Jev offered without a key", lang)
		}
		app.chats.decideKey = "  ts-test-not-a-real-key-0000 "
		if err := tt.Click(spoken(L, L.T("decide.key.save"), L.T("decide.key"))); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		ps := decidePatches(sent)
		if len(ps) != 1 || ps[0].Key == nil || *ps[0].Key != "ts-test-not-a-real-key-0000" || ps[0].Jev != nil {
			t.Fatalf("%s: Save sent %#v", lang, ps)
		}
		if app.chats.decideKey != "" || !hasText(tt, L.T("said.decide.key.on")) {
			t.Fatalf("%s: the field kept the key or no word: %q", lang, tt.Texts())
		}
		// With a key: the choice; picking Jev sends it and says so.
		tt.Frame()
		*sent = nil
		if err := tt.Click(L.T("decide.pick.jev")); err != nil {
			t.Fatalf("%s: %v in %q", lang, err, tt.Texts())
		}
		tt.Frame()
		ps = decidePatches(sent)
		if len(ps) != 1 || ps[0].Jev == nil || !*ps[0].Jev {
			t.Fatalf("%s: the pick sent %#v", lang, ps)
		}
		tt.Frame()
		if !hasText(tt, L.T("decide.on")) || !hasText(tt, L.T("said.decide.on")) {
			t.Fatalf("%s: the on line isn't shown: %q", lang, tt.Texts())
		}
		// Remove key asks in place, then sends an empty key.
		*sent = nil
		if err := tt.Click(spoken(L, L.T("decide.key.forget"), L.T("decide.key"))); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		if !hasText(tt, L.T("decide.key.forget.ask")) || len(decidePatches(sent)) != 0 {
			t.Fatalf("%s: Remove key didn't ask first", lang)
		}
		if err := tt.Click(spoken(L, L.T("decide.key.forget"), L.T("decide.key"))); err != nil {
			t.Fatal(err)
		}
		tt.Frame()
		ps = decidePatches(sent)
		if len(ps) != 1 || ps[0].Key == nil || *ps[0].Key != "" {
			t.Fatalf("%s: Remove sent %#v", lang, ps)
		}
	}
}

// Shots: DUCTER_DECIDE_SHOTS=<dir> go test ./internal/views -run TestDecideShots
func TestDecideShots(t *testing.T) {
	dir := os.Getenv("DUCTER_DECIDE_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_DECIDE_SHOTS not set")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			for _, w := range []int{1000, 1150, 1400} {
				for _, st := range []string{"closed", "nokey", "key", "on", "ask"} {
					d := &protocol.DecideSettings{Offered: true, Key: st != "nokey", Jev: st == "on"}
					app, _, _ := decideApp(t, lang, d, 3200)
					L := app.L
					app.Local.SetAppearance(mode)
					app.chats.decideAsk = st == "ask"
					if st == "closed" {
						app.open = map[string]bool{}
					}
					tt := ui.NewTesterWith(app.View, w, 3200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetScale(2)
					tt.Frame()
					tt.Frame()
					img := tt.Image()
					r, ok := tt.Find(L.T("partner.more"))
					if !ok {
						t.Fatalf("%s: no More in %q", lang, tt.Texts())
					}
					d596Write(t, dir, fmt.Sprintf("mac-%s-%d-%s-%s-crop-2x", st, w, lang, mode), img.SubImage(image.Rect(int((r.X-60)*2), int((r.Y-30)*2), img.Bounds().Max.X, min(img.Bounds().Max.Y, int((r.Y+620)*2)))))
				}
			}
		}
	}
}
