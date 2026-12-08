package views

import (
	"encoding/json"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D-PENDING-MERGEDBASE: more words to a task after its work was merged: one
// plain line, carrying on from the latest base or the working copy kept as it
// was. The web's fresh-base.test.ts checks the same words.
func TestFreshBaseLine(t *testing.T) {
	cases := []struct {
		lang                       i18n.Lang
		started, kept, other, push string
	}{
		{i18n.ZH, "之前的改动已经合并了，这次从最新的 main 接着做", "之前的改动已经合并了，没提交的改动原样留着，没有重置", "之前的改动已经合并了，工作副本原样留着，没有重置", "之前的改动已经合并了，没推送的提交原样留着，没有重置"},
		{i18n.EN, "Its earlier work was merged, so this carries on from the latest main", "Its earlier work was merged; its uncommitted changes stay as they are, nothing reset", "Its earlier work was merged; its working copy stays as it is, nothing reset", "Its earlier work was merged; its commits not yet pushed stay as they are, nothing reset"},
	}
	for _, c := range cases {
		app, _ := iaApp(t, c.lang)
		for raw, want := range map[string]string{
			`{"freshBase":{"branch":"ducter/login-2","was":"ducter/login","base":"main","at":"1a2b3c4","merged":true}}`: c.started,
			`{"freshBase":{"kept":"uncommitted","branch":"ducter/login","base":"main","merged":true}}`:                  c.kept,
			`{"freshBase":{"kept":"busy","branch":"ducter/login","base":"main","merged":true}}`:                         c.other,
			`{"freshBase":{"kept":"unpushed","branch":"ducter/login","base":"main","merged":true}}`:                     c.push,
		} {
			b, ok := noteOf("its earlier work was merged; …", json.RawMessage(raw))
			if !ok {
				t.Fatalf("no note for %s", raw)
			}
			if got := app.noteLine(&b); got != want {
				t.Errorf("%s %s: %q", c.lang, raw, got)
			}
		}
	}
}
