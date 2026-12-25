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

// D969, D1022, D1158: 小判断 / Quick calls in Settings › 伙伴 › 更多. The web's twin:
// packages/core/test/mention-read.test.ts (the home) and quick-calls.tsx DecideRows.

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
		// Closed, it says who makes them.
		for by, d := range map[string]*protocol.DecideSettings{
			"jev":    {Offered: true, Key: true, Jev: true}, // an older home says only jev
			"gemini": {Offered: true, GeminiKey: true, Backend: "gemini"},
			"model":  {Offered: true, GeminiKey: true, Backend: "model"},
		} {
			closed, _, _ := decideApp(t, lang, d, 3200)
			closed.open = map[string]bool{}
			ct := ui.NewTesterWith(closed.View, 1150, 3200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			ct.Frame()
			ct.Frame()
			if !hasText(ct, L.T("decide.pick."+by)) || hasText(ct, L.T("decide.who")) {
				t.Fatalf("%s: the closed row doesn't say %s: %q", lang, by, ct.Texts())
			}
		}
		// Opened with no key: the three, your cheapest model making them, and no key field yet.
		app, sent, tt := decideApp(t, lang, &protocol.DecideSettings{Offered: true, Backend: "model"}, 3200)
		for _, w := range []string{"decide.row", "decide.line", "decide.pick.model", "decide.pick.jev", "decide.pick.gemini"} {
			if !hasText(tt, L.T(w)) {
				t.Fatalf("%s: no %q in %q", lang, w, tt.Texts())
			}
		}
		if hasText(tt, L.T("decide.key", "Gemini")) || hasText(tt, L.T("decide.key", "TypeSafe")) {
			t.Fatalf("%s: a key field before anything was picked", lang)
		}
		// Each one: picking it with no key opens its own key field, says whom the words go to, and sends
		// nothing; saving sends the key and the pick together, and the field keeps nothing.
		for _, x := range []struct{ by, key, name, on string }{{"jev", "TypeSafe", "Jev", "decide.on"}, {"gemini", "Gemini", "Gemini", "decide.on.gemini"}} {
			*sent = nil
			decideClick(t, tt, L.T("decide.pick."+x.by))
			if !hasText(tt, L.T("decide.need."+x.by)) || !hasText(tt, L.T("decide.key", x.key)) || len(decidePatches(sent)) != 0 {
				t.Fatalf("%s %s: picked with no key: %#v %q", lang, x.by, decidePatches(sent), tt.Texts())
			}
			app.chats.decideKey = "  not-a-real-key "
			decideClick(t, tt, spoken(L, L.T("decide.key.save"), L.T("decide.key", x.key)))
			ps := decidePatches(sent)
			if len(ps) != 1 || ps[0].Backend != x.by || ps[0].Jev != nil {
				t.Fatalf("%s %s: Save sent %#v", lang, x.by, ps)
			}
			got, other := ps[0].Key, ps[0].GeminiKey
			if x.by == "gemini" {
				got, other = other, got
			}
			if got == nil || *got != "not-a-real-key" || other != nil {
				t.Fatalf("%s %s: Save sent the key wrong: %#v", lang, x.by, ps[0])
			}
			if app.chats.decideKey != "" || !hasText(tt, L.T(x.on)) || !hasText(tt, L.T("said.decide.on", x.name)) || hasText(tt, L.T("decide.key.save")) {
				t.Fatalf("%s %s: after Save: %q", lang, x.by, tt.Texts())
			}
		}
		// Gemini is in use and both keys are kept: Jev's goes and nothing else changes.
		*sent = nil
		decideClick(t, tt, spoken(L, L.T("decide.key.forget"), L.T("decide.key", "TypeSafe")))
		if !hasText(tt, L.T("decide.key.forget.idle", "Jev")) || len(decidePatches(sent)) != 0 {
			t.Fatalf("%s: Remove key didn't ask first", lang)
		}
		decideClick(t, tt, spoken(L, L.T("decide.key.forget"), L.T("decide.key", "TypeSafe")))
		ps := decidePatches(sent)
		if len(ps) != 1 || ps[0].Key == nil || *ps[0].Key != "" || ps[0].GeminiKey != nil || ps[0].Backend != "" {
			t.Fatalf("%s: Remove sent %#v", lang, ps)
		}
		if !hasText(tt, L.T("said.decide.key.gone", "TypeSafe")) || !hasText(tt, L.T("decide.on.gemini")) {
			t.Fatalf("%s: removing Jev's key turned Gemini off: %q", lang, tt.Texts())
		}
		// Gemini's own key goes: back to your cheapest model.
		*sent = nil
		decideClick(t, tt, spoken(L, L.T("decide.key.forget"), L.T("decide.key", "Gemini")))
		if !hasText(tt, L.T("decide.key.forget.ask", "Gemini")) {
			t.Fatalf("%s: the ask doesn't say what it goes back to: %q", lang, tt.Texts())
		}
		decideClick(t, tt, spoken(L, L.T("decide.key.forget"), L.T("decide.key", "Gemini")))
		ps = decidePatches(sent)
		if len(ps) != 1 || ps[0].GeminiKey == nil || *ps[0].GeminiKey != "" || ps[0].Key != nil {
			t.Fatalf("%s: Remove sent %#v", lang, ps)
		}
		if !hasText(tt, L.T("decide.line")) || !hasText(tt, L.T("said.decide.key.off")) {
			t.Fatalf("%s: not back on the cheapest model: %q", lang, tt.Texts())
		}
		// An older home knows Jev alone: no Gemini, and the patch it understands.
		_, sent, tt = decideApp(t, lang, &protocol.DecideSettings{Offered: true, Key: true}, 3200)
		if hasText(tt, L.T("decide.pick.gemini")) {
			t.Fatalf("%s: Gemini offered on a home that ignores it", lang)
		}
		decideClick(t, tt, L.T("decide.pick.jev"))
		ps = decidePatches(sent)
		if len(ps) != 1 || ps[0].Jev == nil || !*ps[0].Jev || ps[0].Backend != "" {
			t.Fatalf("%s: an older home was sent %#v", lang, ps)
		}
	}
}

func decideClick(t *testing.T, tt *ui.Tester, label string) {
	t.Helper()
	if err := tt.Click(label); err != nil {
		t.Fatalf("%v in %q", err, tt.Texts())
	}
	tt.Frame()
	tt.Frame()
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
				for _, st := range []string{"closed", "model", "need", "on", "ask"} {
					d := &protocol.DecideSettings{Offered: true, Backend: "model"}
					if st == "on" || st == "ask" {
						d = &protocol.DecideSettings{Offered: true, Key: true, GeminiKey: true, Backend: "gemini"}
					}
					app, _, _ := decideApp(t, lang, d, 3200)
					L := app.L
					app.Local.SetAppearance(mode)
					if st == "ask" {
						app.chats.decideAsk = "gemini"
					}
					if st == "need" {
						app.chats.decideWant = "gemini"
					}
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
					d596Write(t, dir, fmt.Sprintf("mac-%s-%d-%s-%s-crop-2x", st, w, lang, mode), img.SubImage(image.Rect(int((r.X-60)*2), int((r.Y-30)*2), img.Bounds().Max.X, min(img.Bounds().Max.Y, int((r.Y+760)*2)))))
				}
			}
		}
	}
}
