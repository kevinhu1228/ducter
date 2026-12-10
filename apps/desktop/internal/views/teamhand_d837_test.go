package views

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D837: a teammate's ask to hand work to an Auto on the Mac: the card says who wants what for
// which Auto, with 接下 / Take it, 以后 {name} 交来的都接 / Always take from {name} and 先不 /
// Not now; the Auto's page carries the kept rule as one quiet line, opened to 移除 / Remove.
func TestD837TeamHand(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		w := func(zh, en string) string { return pastWord(lang, zh, en) }
		L := i18n.New(lang)
		app, sent := pastApp(t, lang)
		card := protocol.Decision{
			DecisionID: "d_hand", Question: w("Steam.yang 想把 接手 mem#11441 交给 PR 保姆", "Steam.yang wants PR Babysitter to take mem#11441"),
			GoLabel: w("接下", "Take it"), HoldLabel: w("先不", "Not now"), DefaultOption: "hold",
			HandFrom: &protocol.HandFromAsk{Chat: "slack", Who: "Steam.yang", Name: "Steam.yang", KeepID: "kp_sitter", Helper: "h1", Auto: w("PR 保姆", "PR Babysitter"), Text: "接手 mem#11441"},
		}
		app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
			ev("channel", protocol.KindDecision, card),
		}})
		tt := ui.NewTesterWith(app.View, 1000, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		frames := func() {
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
		}
		frames()
		texts := strings.Join(tt.Texts(), " ")
		for _, want := range []string{card.Question, card.GoLabel, L.T("hand.takeAlways", "Steam.yang"), card.HoldLabel} {
			if !strings.Contains(texts, want) {
				t.Errorf("%s: no %q in %q", lang, want, texts)
			}
		}
		// The second choice keeps the rule: Go with always, carried out by the home.
		n := len(*sent)
		about := []rune(card.Question)
		if len(about) > 40 {
			about = append(about[:40], '…')
		}
		if err := tt.Click(spoken(L, L.T("hand.takeAlways", "Steam.yang"), string(about))); err != nil {
			t.Fatalf("%s: the always tap: %v", lang, err)
		}
		kept := false
		for _, f := range (*sent)[n:] {
			if d, ok := f.(protocol.Decide); ok && d.DecisionID == "d_hand" && d.Option == "go" && d.Always {
				kept = true
			}
		}
		if !kept {
			t.Errorf("%s: the always tap did not send decide go+always: %#v", lang, (*sent)[n:])
		}

		// The Auto's page: the rule is one quiet line; opening it offers 移除 / Remove.
		now := time.Now().UTC().Format(time.RFC3339Nano)
		page := &protocol.KeepPage{
			KeepSheet: protocol.KeepSheet{ID: "kp_sitter", Title: w("PR 保姆", "PR Babysitter"), Life: "on", Run: "perItem", Since: now},
			Said:      w("盯交给你的 PR，修到能合并，绝不自己合并", "Only the PRs handed to you; get them ready to merge, never merge"),
			TakesFrom: []protocol.TeamHandRule{{ID: "hr_1", Chat: "slack", Who: "Steam.yang", Text: w("以后 Steam.yang 交来的都接", "Whatever Steam.yang hands it"), At: now}},
		}
		app.S.KeepPages = map[string]*protocol.KeepPage{"kp_sitter": page}
		app.Route, app.oh.keep = RouteOnHand, keepState{open: "kp_sitter"}
		kt := ui.NewTesterWith(app.View, 1150, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		kt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		for i := 0; i < 4; i++ {
			kt.Frame()
			kt.Advance(200 * time.Millisecond)
		}
		all := strings.Join(kt.Texts(), " ")
		for _, want := range []string{L.T("keep.rule.takesFrom"), L.T("keep.takesFrom", "Steam.yang")} {
			if !strings.Contains(all, want) {
				t.Errorf("%s: no %q on the page: %q", lang, want, all)
			}
		}
		// Opened, the row offers the quiet removal and the way to keep it.
		app.oh.keep.edit.open = "takes:hr_1"
		for i := 0; i < 4; i++ {
			kt.Frame()
			kt.Advance(200 * time.Millisecond)
		}
		opened := strings.Join(kt.Texts(), " ")
		for _, want := range []string{L.T("keep.takesFrom.remove"), L.T("keep.takesFrom.keep")} {
			if !strings.Contains(opened, want) {
				t.Errorf("%s: opened, no %q: %q", lang, want, opened)
			}
		}
		n = len(*sent)
		if err := kt.Click(L.T("keep.takesFrom.remove")); err != nil {
			t.Fatalf("%s: remove: %v", lang, err)
		}
		removed := false
		for _, f := range (*sent)[n:] {
			if c, ok := f.(protocol.KeepChangeReq); ok && c.ID == "kp_sitter" && c.Change.HandRuleRemove == "hr_1" {
				removed = true
			}
		}
		if !removed {
			t.Errorf("%s: remove did not send handRuleRemove: %#v", lang, (*sent)[n:])
		}
	}
}
