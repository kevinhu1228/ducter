package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Settings pass 9 (D857's leftover): the colleague switches (D846, D850) show once an Auto has an
// inbox here, or while either is on; Find a setting finds them only then.
func TestColleagueSwitchesNeedAnInbox(t *testing.T) {
	app, _ := homeApp(t, i18n.ZH, false)
	found := func() bool {
		for _, h := range app.setFind("夜里可以替你问同事的伙伴") {
			if h.e.id == "nightasks" {
				return true
			}
		}
		return false
	}
	app.S.OnHand = &protocol.OnHand{}
	if app.colleaguesShown() || found() {
		t.Fatal("with no Auto's inbox the colleague switches show")
	}
	app.S.OnHand.Keeps = []protocol.KeepSheet{{Address: &protocol.KeepAddress{Name: "expense-check"}}}
	if !app.colleaguesShown() || !found() {
		t.Fatal("an Auto with an inbox doesn't bring the colleague switches")
	}
	app.S.OnHand.Keeps = nil
	on := true
	if app.S.Settings == nil {
		app.S.Settings = &protocol.Settings{}
	}
	app.S.Settings.Peers = &protocol.Peers{KnowledgeAsks: &on}
	if !app.colleaguesShown() {
		t.Fatal("a switch that is on is hidden, so it can't be turned off")
	}
}
