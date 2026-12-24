package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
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

// DUCTER_SHOTS_DIR=$PWD/../../.shots/one-copy/mac go test ./internal/views -run OneCopyShots
func TestOneCopyShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	save := func(tt *ui.Tester, name string) {
		todoFrames(tt, 6)
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, withLights(tt.Image())); err != nil {
			t.Fatal(err)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			for _, w := range []int{1000, 1400} {
				tag := fmt.Sprintf("%d-%s-%s", w, lang, mode)
				app, _ := tinycart(t, lang, 3*time.Minute)
				app.Local = hints.Open(t.TempDir())
				app.Local.SetAppearance(mode)
				k := &protocol.CantStart{Why: "clone_failed", Download: true, Computer: "Macbook Pro M3", What: "nowledge-mem", Device: "w1", Harness: "claude-code",
					More: "couldn't download what /Users/weyl/dev/nowledge-mem still lacks of origin/main: error: RPC failed; curl 18 transfer closed with outstanding read data remaining\nfetch-pack: unexpected disconnect while reading sideband packet\nfatal: early EOF"}
				if lang == i18n.EN {
					k.Elsewhere = &protocol.CantElsewhere{Device: "w2", Name: "haswell"}
				}
				app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
					protocol.NewEvent(950, time.Now().UTC().Format(time.RFC3339Nano), "default", protocol.TaskStream("t_fix"), protocol.OriginSystem, protocol.KindTaskState,
						protocol.TaskState{TaskID: "t_fix", Attention: protocol.Failed, Residency: "archived", Reason: app.cantLine(k), Cant: k}),
				}})
				app.OpenTask("t_fix")
				tt := ui.NewTesterWith(app.View, w, 760, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				todoFrames(tt, 3)
				save(tt, "card-"+tag)
				if err := tt.Click(app.L.T("cant.why")); err != nil {
					t.Fatalf("%s: %v", tag, err)
				}
				save(tt, "card-why-"+tag)

				nt, _, _ := tuneAppUI(t, lang, []protocol.PlaceChoice{tuneHelRepo, tuneNone}, tuneCandsAtHel())
				nt.Local.SetAppearance(mode)
				nt.nt.words = map[i18n.Lang]string{i18n.ZH: "把 con 的设置页改成两栏", i18n.EN: "Make con's settings page two columns"}[lang]
				nt.Receive(protocol.ServerFrame{T: "task_new_options", Places: []protocol.PlaceChoice{tuneHelRepo, tuneNone}, Candidates: tuneCandsAtHel(), Models: tuneModels(), DucterFolders: tuneFolders})
				rows, _ := nt.ntCands(nt.S.NewTaskOptions.Candidates)
				nt.pickAgent(rows[1], topCandidate(rows), true)
				nt.nt.clone = &ntClone{device: "dev_mac", address: "nowledge-co/mem", cid: "c1"}
				nt.Receive(protocol.ServerFrame{T: "project_clone_result", OK: false, ClientID: "c1", Device: "dev_mac", Reason: "timeout", Message: "Nothing arrived for 5 minutes, so the download was stopped."})
				nt.drainNewTask()
				tt = ui.NewTesterWith(nt.View, w, 760, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				todoFrames(tt, 3)
				if !hasText(tt, nt.L.T("newtask.clone.err.timeout")) {
					t.Fatalf("%s: no timeout line: %q", tag, tt.Texts())
				}
				save(tt, "clone-timeout-"+tag)
			}
		}
	}
}
