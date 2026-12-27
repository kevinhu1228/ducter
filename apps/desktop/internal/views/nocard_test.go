package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// A task known by its events before its card came (just opened, or the link just back) is drawn like
// any other. It closed the app on 2026-12-27: All tasks, compact, read its card.
func TestATaskWithoutItsCardIsDrawn(t *testing.T) {
	for _, compact := range []bool{true, false} {
		for _, att := range []protocol.Attention{protocol.Working, protocol.NeedsYou, protocol.Failed, protocol.Blocked, protocol.Done, protocol.Queued} {
			app, tt, _ := goingApp(t, i18n.EN)
			app.Local.SetBoardCompact(compact)
			app.oh.wayOn = true
			goingSettle(tt)
			x := app.S.Task("g1")
			x.Card = nil
			x.Open = &protocol.TaskOpen{TaskID: "g1", Title: "Just opened"}
			x.State = &protocol.TaskState{TaskID: "g1", Attention: att}
			goingSettle(tt)
			tt.SetSize(1400, 2600)
			goingSettle(tt)
			app.OpenTask("g1")
			goingSettle(tt)
		}
	}
}
