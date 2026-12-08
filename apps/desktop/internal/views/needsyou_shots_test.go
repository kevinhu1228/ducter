package views

// D-PENDING-NEEDSYOU: the author's board in pictures, Tasks after the door and the conversation's
// door over the composer: zh and en, light and dark, 1000, 1150 and 1400, with 2x crops of 待你处理.
//
//	DUCTER_SHOTS_DIR=$PWD/.shots/needs-you go test ./internal/views -run TestNeedsYouShots
//
// NEEDS_SHOT_TAG names the run (before / after).

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

func TestNeedsYouShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	tag := os.Getenv("NEEDS_SHOT_TAG")
	if tag == "" {
		tag = "after"
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := "light"
			if dark {
				paper = "dark"
			}
			for _, w := range []int{1000, 1150, 1400} {
				app := needsFixture(t, lang)
				if dark {
					app.T = theme.PebbleDark()
				}
				app.Route = RouteOnHand
				tt := ui.NewTesterWith(app.View, w, 1300, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.Frame()
				for i := 0; i < 6; i++ {
					tt.Advance(300 * time.Millisecond)
					tt.Frame()
				}
				base := fmt.Sprintf("%s-tasks-%s-%s-%d", tag, langName(lang), paper, w)
				writeSubjectShot(t, filepath.Join(dir, base+".png"), tt.Image())
				if b, ok := tt.Find(app.L.T("lane.needs_you")); ok && w == 1150 {
					b.H = 560
					b.W = 760
					cropSubjectCard(t, filepath.Join(dir, base+"-needs@2x.png"), tt.Image(), b, 2)
				}
			}
			// The conversation with one thing waiting (the paused Auto): the door over the composer.
			app := needsFixture(t, lang)
			if dark {
				app.T = theme.PebbleDark()
			}
			app.S.OnHand.Truth.NeedsYou = app.S.OnHand.Truth.NeedsYou[2:]
			for i := range app.S.OnHand.Tasks {
				c := &app.S.OnHand.Tasks[i]
				if c.TaskID == "stop3d" || c.TaskID == "asks" {
					c.Attention, c.Truth = protocol.Done, &protocol.TaskTruth{State: protocol.TruthDone}
				}
			}
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
				protocol.NewEvent(3, time.Now().UTC().Format(time.RFC3339), "default", "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_merge", Option: "go", By: "user"}),
			}})
			app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: app.S.OnHand})
			app.Route = RouteConversation
			tt := ui.NewTesterWith(app.View, 1150, 820, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetScale(2)
			tt.SetDark(dark)
			tt.Frame()
			for i := 0; i < 6; i++ {
				tt.Advance(300 * time.Millisecond)
				tt.Frame()
			}
			writeSubjectShot(t, filepath.Join(dir, fmt.Sprintf("%s-conv-one-%s-%s-1150.png", tag, langName(lang), paper)), tt.Image())
		}
	}
}
