package views

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// DUCTER_TRANSCRIPT_SHOTS=<dir> go test ./internal/views -run FoldStepsShots: D1037's review shots,
// a task at work and a finished one opened, its runs of steps folded between the agent's words,
// then one run opened.
func TestFoldStepsShots(t *testing.T) {
	if os.Getenv("DUCTER_TRANSCRIPT_SHOTS") == "" {
		t.Skip("DUCTER_TRANSCRIPT_SHOTS=<dir> to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := memTask(t, lang, "running")
		tt.Advance(time.Second)
		tt.Frame()
		shotTo(t, tt, fmt.Sprintf("d1037-running-%s", lang))
		app2, tt2 := memTask(t, lang, "done")
		for _, tu := range turnsOf(app2.blocks(app2.S.Task("mem1"))) {
			app2.open[fmt.Sprintf("turn:mem1:%d", tu.Seq)] = true
		}
		tt2.Advance(time.Second)
		tt2.Frame()
		shotTo(t, tt2, fmt.Sprintf("d1037-done-folded-%s", lang))
		openStretches(app2, "mem1")
		tt2.Advance(time.Second)
		tt2.Frame()
		shotTo(t, tt2, fmt.Sprintf("d1037-done-open-%s", lang))
		_ = app
	}
}
