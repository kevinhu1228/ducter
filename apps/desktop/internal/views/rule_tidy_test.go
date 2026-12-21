package views

import (
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1086 (#782): a rule for a computer that is gone, and one a newer rule says
// again, say so quietly on their own rows in 做事的规则; nothing else moves.
func TestRuleTidyLines(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app := d370App(t, lang, false)
		w := map[i18n.Lang][3]string{
			i18n.ZH: {"要编译的都放 old-mini 上", "前端的事 → Claude Code", "前端的事 → Claude Code"},
			i18n.EN: {"Builds go on old-mini", "Frontend work → Claude Code", "Frontend work → Claude Code"},
		}[lang]
		rules := append([]protocol.RuleView{}, app.S.Rules...)
		rules = append(rules,
			protocol.RuleView{ID: "r3", Harness: "codex", Text: w[0], Kinds: []string{"code"}, Device: "old-mini", Tidy: "gone"},
			protocol.RuleView{ID: "r4", Harness: "claude-code", Text: w[1], Match: []string{"前端", "frontend"}, Tidy: "same"},
			protocol.RuleView{ID: "r5", Harness: "claude-code", Text: w[2], Match: []string{"frontend", "前端"}},
		)
		app.Receive(protocol.ServerFrame{T: "rules", Rules: rules, Defaults: []protocol.KindDefault{{Work: "rest", Harness: "claude-code", Model: "opus"}}})
		tt := ui.NewTesterWith(app.View, 1280, 2600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		if err := tt.Click(L.T("loadout.rules.title")); err != nil {
			t.Fatalf("%s: open 做事的规则: %v", lang, err)
		}
		tt.Frame()
		for _, want := range []string{L.T("rule.tidy.gone", "old-mini"), L.T("rule.tidy.same")} {
			if !hasText(tt, want) {
				t.Errorf("%s: no %q in %q", lang, want, tt.Texts())
			}
		}
		// The rule it repeats, and the rules with nothing to tidy, keep what they cover.
		if !hasText(tt, app.ruleCovers(app.S.Rules[0])) || !hasText(tt, app.ruleCovers(rules[3])) {
			t.Errorf("%s: a rule with nothing to tidy lost its covers line", lang)
		}
		if dir := os.Getenv("DUCTER_TIDY_SHOTS"); dir != "" {
			t.Setenv("DUCTER_SHOTS_DIR", dir)
			settle := func() {
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
			}
			for _, wd := range []int{1000, 1400} {
				tt.SetSize(wd, 1400)
				tt.SetScale(2)
				d302Both(t, app, tt, settle, "rule-tidy-"+itoa(int64(wd)), lang)
			}
		}
	}
}
