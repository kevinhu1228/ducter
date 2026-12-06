package views

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING-BRIDGEHONEST: the conversation's S3 line when Mem gives no read receipt (Mem Cloud's
// `receipt_available: false`). Before: 「…它可能停了」 said from an unknown; after: only that no
// answer has reached Ducter. The lines are the partner's own copy (packages/partner/src/bridge-out.ts).
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../../.shots/bridge-honest/mac \
//	  go test ./internal/views -run BridgeHonestShots
func TestBridgeHonestShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	words := map[i18n.Lang]map[string]string{
		i18n.ZH: {
			"asked":  "问问我那个 Codex：bridge 那块写到哪了，今晚能不能提 PR？",
			"ack":    "好，我替你问它。",
			"q":      "bridge 那块写到哪了，今晚能不能提 PR？",
			"later":  "在吗，CI 那边怎么样",
			"before": "Codex 还没回你 2 小时前问的「bridge 那块写到哪了，今晚能不能提 PR？」，它可能停了。回了我马上告诉你。",
			"after":  "还没收到 Codex 的回话：你 2 小时前问的「bridge 那块写到哪了，今晚能不能提 PR？」。回了我马上告诉你。",
		},
		i18n.EN: {
			"asked":  "Ask my Codex how far the bridge work got, and whether it can open the PR tonight.",
			"ack":    "Okay, I'll ask it for you.",
			"q":      "How far did the bridge work get? Can you open the PR tonight?",
			"later":  "Hey, how's CI looking?",
			"before": "Codex hasn't answered what you asked 2 hours ago (\"Ask my Codex how far the bridge wor…\"); it may have stopped. I'll tell you as soon as it does.",
			"after":  "I haven't heard back from Codex on what you asked 2 hours ago (\"Ask my Codex how far the bridge wor…\"). I'll tell you as soon as I do.",
		},
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := "light"
			if dark {
				mode = "dark"
			}
			for _, stage := range []string{"before", "after"} {
				for _, width := range []int{1000, 1400} {
					w := words[lang]
					app, _ := iaApp(t, lang)
					app.Status = client.Connected
					app.LocaleFixed = true
					if dark {
						app.T = theme.PebbleDark()
					}
					app.Receive(settingsFrame())
					t0 := time.Now().Add(-2*time.Hour - 10*time.Minute)
					ts := func(d time.Duration) string { return t0.Add(d).UTC().Format(time.RFC3339Nano) }
					sent := map[string]any{"direction": "out", "messageId": "bm-o1", "opId": "bo-1", "operation": "op-1", "decisionId": "d1", "contact": "ct-codex", "to": "Codex", "agent": "Codex", "mine": true, "text": w["q"], "state": "sent"}
					evs := []protocol.LogEvent{
						protocol.NewEvent(1, ts(0), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, map[string]any{"text": w["asked"]}),
						protocol.NewEvent(2, ts(time.Second), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, map[string]any{"text": w["ack"]}),
						protocol.NewEvent(3, ts(time.Minute), "default", "channel", protocol.OriginPartner, protocol.KindBridgeMsg, sent),
						protocol.NewEvent(4, ts(2*time.Hour+5*time.Minute), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, map[string]any{"text": w["later"]}),
						protocol.NewEvent(5, ts(2*time.Hour+5*time.Minute+time.Second), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, map[string]any{"text": w[stage]}),
					}
					for _, e := range evs {
						app.S.ApplyEvent(e)
					}
					tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(120 * time.Millisecond)
					}
					shotTester(t, tt, fmt.Sprintf("mac-%d-%s-%s-%s", width, lang, mode, stage))
				}
			}
		}
	}
}
