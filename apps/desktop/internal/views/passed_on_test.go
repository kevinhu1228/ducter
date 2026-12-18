package views

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// hel, 2026-12-10: 「小玛看一下？」 in a Slack thread went to 小玛, and the
// default's conversation showed the person's line alone. Now a line under it
// says 小玛 has it; 小玛's own conversation says where the words came from,
// with a link that opens them in Slack.

const passedLink = "https://acme.slack.com/archives/C0FAQ/p1796877301062319?thread_ts=1796873969.579239&cid=C0FAQ"

func passedApp(t *testing.T, lang i18n.Lang, side string) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	ma, ask := "小玛", "小玛看一下？"
	if lang == i18n.EN {
		ma, ask = "Ma", "Ma, can you take a look?"
	}
	review := appWords(lang, "第二版 P1 和 P3 可以了。P2 还写着 SAVE20，上一版就建议去掉：常驻的码会让原价失去意义。", "Version 2's P1 and P3 are good. P2 still names SAVE20, which I asked to drop last time: a standing code makes the list price meaningless.")
	ci := appWords(lang, "community #1185 的两处修复已经复审通过，CI 还在跑。", "The two fixes on community #1185 passed review; CI is still running.")
	at := time.Now().Add(-2 * time.Minute).UTC().Format(time.RFC3339)
	// Each row reads true: the default's last words are the person's ask (passed on), 小玛's its review.
	shown := "default"
	if side == "to" {
		shown = "p4"
		app.Receive(protocol.ServerFrame{T: "welcome", Persona: "p4", PersonaName: ma})
		app.Local.SetPartner("p4")
	}
	app.Receive(protocol.ServerFrame{T: "partners", Partners: []protocol.PartnerInfo{
		{ID: "default", Name: "Ducter", Look: "sand", Last: &protocol.PartnerLast{Text: ask, At: at, You: true}},
		{ID: "p4", Name: ma, Look: "sage", Last: &protocol.PartnerLast{Text: review, At: at}},
	}, Shown: shown})
	evs := []protocol.LogEvent{}
	if side == "from" {
		evs = append(evs, mev(1, 20*time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: ci}))
	}
	switch side {
	case "from":
		evs = append(evs,
			mev(2, 3*time.Minute, "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: ask, Via: "slack"}),
			mev(3, 3*time.Minute, "channel", protocol.OriginSystem, protocol.KindPassedOn, protocol.PassedOn{AboutSeq: 2, To: "p4", How: "switch"}),
		)
	case "to":
		evs = append(evs,
			mev(1, 3*time.Minute, "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: ask, Passed: &protocol.PassedFrom{From: "default", Via: "slack", Link: passedLink}}),
			mev(2, 2*time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{ReplyTo: 1, Text: review}),
		)
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	return app
}

func passedTester(app *App, w, h int, dark bool) *ui.Tester {
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetDark(dark)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(400 * time.Millisecond)
	}
	return tt
}

func TestPassedOnLine(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := passedApp(t, lang, "from")
		tt := passedTester(app, 1150, 900, false)
		want := app.L.T("partners.passed.to", map[i18n.Lang]string{i18n.ZH: "小玛", i18n.EN: "Ma"}[lang])
		if !hasText(tt, autospace(want)) && !hasText(tt, want) {
			t.Fatalf("%s: no %q in %q", lang, want, tt.Texts())
		}
		if err := tt.Click(want); err != nil {
			t.Fatalf("%s: the line isn't a button: %v", lang, err)
		}
		tt.Frame()
		if app.shownPartnerID() != "p4" {
			t.Errorf("%s: a tap didn't show 小玛: %s", lang, app.shownPartnerID())
		}
	}
}

func TestPassedFromSlackLine(t *testing.T) {
	app := passedApp(t, i18n.ZH, "to")
	tt := passedTester(app, 1150, 900, false)
	for _, want := range []string{"Ducter 从 Slack 转过来的", "在 Slack 里看"} {
		if !hasText(tt, autospace(want)) && !hasText(tt, want) {
			t.Errorf("no %q in %q", want, tt.Texts())
		}
	}
	// Words passed on in the app (no chat app): as before, and no link.
	app2, _ := iaApp(t, i18n.ZH)
	app2.LocaleFixed = true
	app2.Receive(protocol.ServerFrame{T: "partners", Partners: []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p4", Name: "小玛", Look: "sage"}}, Shown: "default"})
	app2.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{mev(2, time.Minute, "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: "周六提醒我", Passed: &protocol.PassedFrom{From: "default", Link: passedLink}})}})
	tt2 := passedTester(app2, 1150, 900, false)
	if !hasText(tt2, autospace("Ducter 转过来的")) && !hasText(tt2, "Ducter 转过来的") {
		t.Errorf("no plain passed line in %q", tt2.Texts())
	}
	if hasText(tt2, autospace("在 Slack 里看")) || hasText(tt2, "在 Slack 里看") {
		t.Errorf("a link without a chat app")
	}
}

// TestPassedShots writes the Mac's shots: both sides at 1000, 1150 and 1400,
// zh and en, light and dark.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/slack-thread-e2e/mac go test ./internal/views -run PassedShots
func TestPassedShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, width := range []int{1000, 1150, 1400} {
				for _, side := range []string{"from", "to"} {
					shotTester(t, passedTester(passedApp(t, lang, side), width, 700, dark), fmt.Sprintf("mac-%s-%d-%s-%s", side, width, lang, mode))
				}
			}
		}
	}
}
