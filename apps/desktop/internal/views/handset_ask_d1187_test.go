package views

import (
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1187: the card that asks to borrow the person's phone says what lending it
// means over its two buttons, and once answered it is their own turn, in the
// words of the button they pressed: 不借 / Not now, never the general Hold.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../../.shots/lend go test ./internal/views -run D1187
func TestD1187LendAsk(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		w := func(zh, en string) string { return pastWord(lang, zh, en) }
		L := i18n.New(lang)
		app, _ := pastApp(t, lang)
		ask := func(id, kind string) protocol.Decision {
			return protocol.Decision{DecisionID: id, TaskID: "t_gym", Question: w("可以用你的 Pixel Fold 打开健身 App 吗？", "May I open the gym app on your Pixel Fold?"), DefaultOption: "hold",
				Handset: &protocol.HandsetAsk{Kind: kind, Device: "p1", Name: "Pixel Fold · Ducter"}}
		}
		app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
			ev("channel", protocol.KindUserMsg, protocol.UserMsg{Text: w("在我手机的健身 App 里看下今天几点关门", "Check in my gym app when it closes today")}),
			ev("channel", protocol.KindDecision, ask("d_no", "use")),
			ev("channel", protocol.KindAIMsg, protocol.AIMsg{Text: w("可以用你的 Pixel Fold 打开健身 App 吗？", "May I open the gym app on your Pixel Fold?"), DecisionID: "d_no"}),
			ev("channel", protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_no", Option: "hold", By: "user"}),
			// D1189: their own words lent it: one line, no question they had already answered.
			ev("channel", protocol.KindDecision, func() protocol.Decision {
				d := ask("d_said", "use")
				d.Question = "lent by their own words"
				return d
			}()),
			ev("channel", protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_said", Option: "go", By: "said", Said: "x"}),
			ev("channel", protocol.KindDecision, ask("d_use", "use")),
			ev("channel", protocol.KindAIMsg, protocol.AIMsg{Text: w("现在方便了吗？还是想用你的 Pixel Fold 看一眼。", "Is now a better time? I'd still like to look on your Pixel Fold."), DecisionID: "d_use"}),
		}})
		tt := ui.NewTesterWith(app.View, 1150, 760, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		frames := func() {
			for i := 0; i < 4; i++ {
				tt.Frame()
				tt.Advance(200 * time.Millisecond)
			}
		}
		frames()
		for _, want := range []string{keepClauses(L.T("handset.ask.what")), L.T("handset.ask.go"), L.T("handset.ask.hold")} {
			if !hasText(tt, want) {
				t.Errorf("%s: no %q in %q", lang, want, tt.Texts())
			}
		}
		if !hasText(tt, L.T("handset.ask.said", "Pixel Fold")) || hasText(tt, "lent by their own words") {
			t.Errorf("%s: a loan by their own words isn't its one line: %q", lang, tt.Texts())
		}
		if hasText(tt, L.T("decision.hold")) && L.T("decision.hold") != L.T("handset.ask.hold") {
			t.Errorf("%s: the general Hold is said: %q", lang, tt.Texts())
		}
		if os.Getenv("DUCTER_SHOTS") == "" {
			continue
		}
		for _, dark := range []bool{false, true} {
			tt.SetDark(dark)
			frames()
			name := "mac-ask-" + string(lang) + map[bool]string{true: "-dark", false: ""}[dark] + ".png"
			f, err := os.Create(filepath.Join(shotsDir(t), name))
			if err != nil {
				t.Fatal(err)
			}
			if err := png.Encode(f, tt.Image()); err != nil {
				t.Fatal(err)
			}
			f.Close()
		}
	}
}
