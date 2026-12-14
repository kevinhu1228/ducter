package views

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1021 (4): every line leads to its work. The partner's line about one task's
// report (no question of the person's before it) carries that task's row, as a
// reply carries its tasks'; a line about nothing in particular carries none.
func TestPartnerLineLeadsToItsTask(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		app.LocaleFixed = true
		now := time.Now().UTC().Format(time.RFC3339)
		title := "迁移技能到 haswell"
		evs := []protocol.LogEvent{
			protocol.NewEvent(2, now, "default", "channel", protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t1", Title: title, Brief: "x", Place: protocol.Place{Kind: "none"}}),
			protocol.NewEvent(3, now, "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "Mac 上的技能迁移还没启动。", AboutTask: "t1"}),
			protocol.NewEvent(4, now, "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "这轮没有新邀评。"}),
		}
		app.Receive(protocol.ServerFrame{T: "events", Events: evs})
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{TaskID: "t1", Title: title, Attention: protocol.Working, Residency: protocol.Parked}}}})
		for _, w := range []int{1000, 1400} {
			tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			rows := 0
			for _, a := range tt.AccessAll() {
				if a.Role == ui.RoleButton && strings.Contains(a.Name, title) {
					rows++
				}
			}
			if rows != 1 {
				t.Errorf("%s %d: the line about the task has %d rows leading to it, want 1: %q", lang, w, rows, tt.Texts())
			}
		}
	}
}
