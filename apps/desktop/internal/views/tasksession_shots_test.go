package views

import (
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The opened task's session view as the author met it: an Auto's release
// task on Codex, mid-run, in rounds every 3 minutes, a dozen rounds behind it
// that only said the same again, Ducter's word to it, a turn of release
// checks (a 40-character sha probed, a grep for 'pypi|PyPI' that found
// nothing, a command still running), and eight background jobs done.
func releaseSession(t *testing.T, lang i18n.Lang, w, h int, dark bool) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.S.Welcomed = true
	zh := lang == i18n.ZH
	pick := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	now := time.Now()
	at := func(ago time.Duration) string { return now.Add(-ago).UTC().Format(time.RFC3339Nano) }
	id, ts := "t_rel", protocol.TaskStream("t_rel")
	var evs []protocol.LogEvent
	seq := int64(0)
	add := func(ago time.Duration, origin protocol.Origin, kind string, body any) {
		seq++
		evs = append(evs, protocol.NewEvent(seq, at(ago), "default", ts, origin, kind, body))
	}
	ok := true
	raw := func(v any) json.RawMessage { b, _ := json.Marshal(v); return b }
	run := func(ago time.Duration, cmd, out string) {
		add(ago, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "tool",
			Tool: &protocol.ToolCall{Name: "exec_command", Input: raw(map[string]string{"command": cmd}), Output: out, OK: &ok}})
	}
	say := func(ago time.Duration, text string) {
		add(ago, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "assistant", Text: text})
	}
	title := pick("发 0.1.203：CI 绿了就打 tag、建 Release、核对各平台的包", "Ship 0.1.203: tag once CI is green, cut the Release, check every platform's build")
	add(70*time.Minute, protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: id, Title: title, Harness: "codex", Model: "gpt-6.2-sol",
		Brief: pick("main 上 0.1.203 的提交 CI 绿了以后：打 v0.1.203，建 GitHub Release，核对 macOS、Windows、Android 的包和 PyPI 都在。每 3 分钟看一次。",
			"Once main's 0.1.203 commit is green: tag v0.1.203, cut the GitHub Release, check the macOS, Windows and Android builds and PyPI are all there. Look every 3 minutes.")})
	add(70*time.Minute, protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: id, Attention: protocol.Working})
	run(69*time.Minute, "gh run list --branch main --limit 3", "in_progress  Release  main  7236e72")
	same := pick("CI 还在跑，等它绿了再打 tag。", "CI is still running; I'll tag once it's green.")
	say(68*time.Minute, same)
	add(68*time.Minute, protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: id, State: "progress", Summary: same})
	add(68*time.Minute, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "system", Text: "turn completed"})
	// Rounds that only said the same again.
	for i := 0; i < 12; i++ {
		ago := time.Duration(60-i*3) * time.Minute
		add(ago, protocol.OriginPartner, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "user", From: "partner",
			Text: pick("到时间了：「3 分钟后再看 CI」。接着做。", `It's time: "Look at CI again in 3 minutes". Carry on.`)})
		say(ago-20*time.Second, same)
		add(ago-30*time.Second, protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: id, State: "progress", Summary: same})
		add(ago-31*time.Second, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "system", Text: "turn completed"})
	}
	// Ducter's word, and the turn under way.
	add(4*time.Minute, protocol.OriginPartner, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "user", From: "partner",
		Text: pick("CI 绿了（7236e72）。打 tag，建 Release，再核对各平台的包。", "CI is green (7236e72). Tag it, cut the Release, then check each platform's build.")})
	run(4*time.Minute-10*time.Second, "test -e .release/7236e7287427e205a6e528f65518abfa3ab2efb9", "")
	run(4*time.Minute-20*time.Second, "git tag v0.1.203 7236e72 && git push origin v0.1.203", "To github.com:wey-gu/ducter.git\n * [new tag] v0.1.203 -> v0.1.203")
	add(4*time.Minute-30*time.Second, protocol.OriginTask, protocol.KindCheckpoint, protocol.Checkpoint{TaskID: id, Text: pick("tag 推上去了，等 Release 的构建", "tag pushed; waiting on the Release build")})
	add(3*time.Minute, protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: id, State: "progress", Summary: same})
	say(3*time.Minute-10*time.Second, pick(
		"tag v0.1.203 推上去了，Release 的构建在跑。Android 那一步上回失败过一次，我先把它的重试记录拉下来看看：[Android 重试记录](https://github.com/wey-gu/ducter/actions/runs/19961102)。",
		"Tag v0.1.203 is pushed and the Release build is running. The Android step failed once last time, so I'm pulling its retry log first: [Android retry log](https://github.com/wey-gu/ducter/actions/runs/19961102)."))
	run(2*time.Minute, "gh run download 19961102 --name android-retry --dir /tmp/android-retry", "")
	run(2*time.Minute-10*time.Second, "gh run view 19961102 --log-failed | tail -n 40", "gradle: BUILD SUCCESSFUL in 3m 12s")
	say(90*time.Second, pick("Android 这次重试一次就过了。接着看 PyPI 和各平台的包。", "Android passed on its first retry this time. PyPI and the platform builds next."))
	no := false
	add(80*time.Second, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "tool",
		Tool: &protocol.ToolCall{Name: "exec_command", Input: raw(map[string]string{"command": "grep -rnE 'pypi|PyPI' .github/workflows/release.yml"}), OK: &no}})
	add(2*time.Second, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "tool",
		Tool: &protocol.ToolCall{Name: "exec_command", Input: raw(map[string]string{"command": "gh release view v0.1.203 --json assets"})}})
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	bg := &protocol.TaskBackground{Done: 8}
	for i := 0; i < 8; i++ {
		zero := 0
		bg.Jobs = append(bg.Jobs, protocol.BgJob{ID: fmt.Sprintf("d%d", i), Kind: "shell", Title: fmt.Sprintf("gh run watch 1996110%d --exit-status", i),
			At: at(time.Duration(40-i*4) * time.Minute), EndedAt: at(time.Duration(38-i*4) * time.Minute), State: "done", Exit: &zero})
	}
	card := protocol.TaskCard{TaskID: id, Persona: "default", Title: title, Harness: "codex", Model: "gpt-6.2-sol", Attention: protocol.Working, Residency: "hot",
		OpenedAt: at(70 * time.Minute), UpdatedAt: at(time.Second), Background: bg,
		Rounds: &protocol.TaskRounds{EveryMs: 3 * 60_000, NextAt: at(-3 * time.Minute)}}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{card}}})
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	if dark {
		tt.SetDark(true)
	}
	app.OpenTask(id)
	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: id, Events: evs})
	for i := 0; i < 6; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	return app, tt
}

// TestTaskSessionShots writes the release session at the Mac's widths, zh
// and en, light and dark, with 2x crops of the transcript's middle and foot.
//
//	DUCTER_SESSION_SHOTS=<.shots/task-session-layout/after> go test ./internal/views -run TaskSessionShots
func TestTaskSessionShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SESSION_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SESSION_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	save := func(name string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		_ = png.Encode(f, img)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := "light"
			if dark {
				paper = "dark"
			}
			for _, w := range []int{1000, 1150, 1400} {
				_, tt := releaseSession(t, lang, w, 1000, dark)
				tt.Move(4, 990)
				tt.Advance(time.Second)
				tt.Frame()
				save(fmt.Sprintf("mac%d-%s-%s", w, lang, paper), tt.Image())
				if w == 1150 {
					tt.SetScale(2)
					tt.Frame()
					tt.Advance(time.Second)
					tt.Frame()
					img := tt.Image()
					sub := func(name string, r image.Rectangle) {
						save(name, img.SubImage(r.Intersect(img.Bounds())))
					}
					sub(fmt.Sprintf("mac%d-%s-%s-mid-2x", w, lang, paper), image.Rect(200*2, 60*2, 950*2, 560*2))
					sub(fmt.Sprintf("mac%d-%s-%s-foot-2x", w, lang, paper), image.Rect(200*2, 560*2, 950*2, 1000*2))
					// The words hovered: their quiet line in the room under them,
					// clear of the next row.
					tt.Move(600, 650)
					tt.Advance(time.Second)
					tt.Frame()
					img = tt.Image()
					sub(fmt.Sprintf("mac%d-%s-%s-hover-2x", w, lang, paper), image.Rect(380*2, 490*2, 1060*2, 740*2))
					tt.SetScale(1)
				}
			}
		}
	}
}
