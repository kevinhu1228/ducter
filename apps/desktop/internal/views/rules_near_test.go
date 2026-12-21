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

// D1087 (#782): near the 50-rule cap, the row that adds a rule says so in
// place of its example; well under it, the example stays.
func TestRulesNearCap(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		for _, n := range []int{3, 46} {
			app := d370App(t, lang, false)
			rules := make([]protocol.RuleView, 0, n)
			for i := 0; i < n; i++ {
				w := map[i18n.Lang]string{i18n.ZH: fmt.Sprintf("提到 repo-%d 的事 → Codex", i+1), i18n.EN: fmt.Sprintf("Work on repo-%d → Codex", i+1)}[lang]
				rules = append(rules, protocol.RuleView{ID: fmt.Sprintf("r%d", i+1), Harness: "codex", Text: w, Match: []string{fmt.Sprintf("repo-%d", i+1)}})
			}
			app.Receive(protocol.ServerFrame{T: "rules", Rules: rules, RulesMax: 50, Defaults: []protocol.KindDefault{{Work: "rest", Harness: "claude-code", Model: "opus"}}})
			tt := ui.NewTesterWith(app.View, 1280, 9000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.Frame()
			tt.Frame()
			if err := tt.Click(L.T("loadout.rules.title")); err != nil {
				t.Fatalf("%s: open 做事的规则: %v", lang, err)
			}
			tt.Frame()
			near := L.T("loadout.rules.near", n, 50)
			if got := hasText(tt, near); got != (n == 46) {
				t.Errorf("%s n=%d: near line shown=%v", lang, n, got)
			}
			if got := hasText(tt, L.T("loadout.rule.add.line")); got != (n == 3) {
				t.Errorf("%s n=%d: example shown=%v", lang, n, got)
			}
			if dir := os.Getenv("DUCTER_TIDY_SHOTS"); dir != "" && n == 46 {
				t.Setenv("DUCTER_SHOTS_DIR", dir)
				settle := func() {
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(300 * time.Millisecond)
					}
				}
				tt.SetSize(1000, 9000)
				tt.SetScale(2)
				d302Both(t, app, tt, settle, "rules-near-1000", lang)
			}
		}
	}
}
