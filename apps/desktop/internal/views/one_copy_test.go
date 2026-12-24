package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1127: a download that broke off, said as that (the web's
// clone-whole.test.ts checks the same words and fixes).
func TestDownloadBrokeOff(t *testing.T) {
	for lang, want := range map[i18n.Lang]string{
		i18n.ZH: "没能开始：mem 的代码没能下载到 Macbook Pro M3 上，它和 Git 服务器的连接断了",
		i18n.EN: "Couldn't start: mem's code couldn't be downloaded to Macbook Pro M3 because its connection to the Git host broke off",
	} {
		app, _ := iaApp(t, lang)
		k := protocol.CantStart{Why: "clone_failed", Download: true, Computer: "Macbook Pro M3", What: "mem", Device: "w1", Harness: "claude-code",
			Elsewhere: &protocol.CantElsewhere{Device: "w2", Name: "haswell"}, More: "error: RPC failed; curl 18"}
		if got := app.cantLine(&k); got != want {
			t.Errorf("%s: %q", lang, got)
		}
		var acts []string
		for _, f := range app.cantFixes(&k) {
			acts = append(acts, f.act)
		}
		if len(acts) != 3 || acts[0] != "start_at" || acts[1] != "reopen" || acts[2] != "why" {
			t.Errorf("%s: fixes %v", lang, acts)
		}
	}
}
