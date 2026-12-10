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

// D-PENDING-DECIDEPORT: 用 Jev 判断 / Decide with Jev in Settings › 聊天软件. The web's twin:
// packages/core/test/mention-read.test.ts (the home) and channels.tsx DecideJev.

func decideApp(t *testing.T, lang i18n.Lang, d *protocol.DecideSettings, h int) (*App, *[]any, *ui.Tester) {
	app, sent := iaApp(t, lang)
	f := settingsFrame()
	f.Settings.Decide = d
	app.Receive(f)
	app.Receive(protocol.ServerFrame{T: "channels", Channels: []protocol.ChannelView{{Kind: "slack", State: "off"}}})
	app.openTab(TabChats)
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
		// Not offered (before E3): nothing at all.
		_, _, tt := decideApp(t, lang, nil, 2400)
		if hasText(tt, L.T("decide.row")) {
			t.Fatalf("%s: drawn while not offered", lang)
		}
		// Offered, no key: the switch is held off and the key field waits; Save sends the key.
		app, sent, tt := decideApp(t, lang, &protocol.DecideSettings{Offered: true}, 2400)
		for _, w := range []string{L.T("decide.head"), L.T("decide.row"), L.T("decide.line"), L.T("decide.key"), L.T("decide.key.kept")} {
			if !hasText(tt, w) {
				t.Fatalf("%s: no %q in %q", lang, w, tt.Texts())
			}
		}
		clickRowSwitch(tt, L.T("decide.row"), L.T("decide.line"), func() bool { return len(decidePatches(sent)) > 0 })
		if len(decidePatches(sent)) != 0 {
			t.Fatalf("%s: the switch turned on without a key", lang)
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
		// With a key: the switch turns it on.
		*sent = nil
		clickRowSwitch(tt, L.T("decide.row"), L.T("decide.line"), func() bool { return len(decidePatches(sent)) > 0 })
		ps = decidePatches(sent)
		if len(ps) != 1 || ps[0].Jev == nil || !*ps[0].Jev {
			t.Fatalf("%s: the switch sent %#v", lang, ps)
		}
		tt.Frame()
		if !hasText(tt, L.T("decide.on")) {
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
				for _, st := range []string{"nokey", "key", "on", "ask"} {
					d := &protocol.DecideSettings{Offered: true, Key: st != "nokey", Jev: st == "on"}
					app, _, _ := decideApp(t, lang, d, 2400)
					L := app.L
					app.Local.SetAppearance(mode)
					app.chats.decideAsk = st == "ask"
					tt := ui.NewTesterWith(app.View, w, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetScale(2)
					tt.Frame()
					tt.Frame()
					img := tt.Image()
					r, ok := tt.Find(L.T("decide.head"))
					if !ok {
						t.Fatalf("%s: no group in %q", lang, tt.Texts())
					}
					d596Write(t, dir, fmt.Sprintf("mac-%s-%d-%s-%s-crop-2x", st, w, lang, mode), img.SubImage(image.Rect(int((r.X-60)*2), int((r.Y-30)*2), img.Bounds().Max.X, min(img.Bounds().Max.Y, int((r.Y+330)*2)))))
				}
			}
		}
	}
}
