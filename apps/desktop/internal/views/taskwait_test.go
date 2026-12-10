package views

import (
	"fmt"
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

// D-PENDING-TASKWAIT (research/311): hel's e3hcw6by, a fix task waiting for
// #13279 to merge. Before, core had made its wait an Auto (kp_602376c267) and
// its row beside an opened task opened the Auto's page; after, core makes no
// Auto of it and the same row opens the task. The views are unchanged: this
// draws both states the home can send.
const waitTask = "e3hcw6by"

func taskWaitApp(t *testing.T, lang i18n.Lang, w int, dark, asAuto bool) (*App, *ui.Tester) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.S.Welcomed = true
	now := time.Now()
	at := func(ago time.Duration) string { return now.Add(-ago).UTC().Format(time.RFC3339Nano) }
	zh := lang == i18n.ZH
	pick := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	reason := pick("#13279 的 Tide 自动合并或 PR 关闭", "Tide merging #13279, or the PR closing")
	card := func(id, title string, att protocol.Attention, ago time.Duration, said string) protocol.TaskCard {
		c := protocol.TaskCard{TaskID: id, Persona: "default", Title: title, Harness: "codex", Attention: att, Residency: "warm",
			OpenedAt: at(ago + 90*time.Minute), UpdatedAt: at(ago), ProjectKey: "github.com/nowledge-co/mem", ProjectName: "mem", Project: "mem"}
		if said != "" {
			c.LastReport = &protocol.Report{TaskID: id, State: "progress", Summary: said}
		}
		return c
	}
	wt := card(waitTask, pick("修复 Dots 的 Bridge 接入和联系人查询问题", "Fix Dots' Bridge sign-up and contact lookup"), protocol.Blocked, 8*time.Minute,
		pick("#13279 已获批准，9 项检查通过，仍开放并等待 Tide 自动合并。", "#13279 is approved and 9 checks pass; it is open and waits for Tide to merge it."))
	wt.Reason = reason
	wt.Changes = &protocol.DiffStat{Files: 1, Adds: 24, Dels: 2}
	cards := []protocol.TaskCard{
		card("m2", pick("跟进 Mem #13193 复审与 Tide 自动合并", "Follow Mem #13193's review and Tide merge"), protocol.Blocked, 10*time.Minute, pick("在等 Tide 合并，CI 都过了。", "Waiting for Tide; CI passed.")),
		wt,
		card("m1", pick("把所有本地 AI 工具接到一个粘贴的提示上", "Connect every local AI tool from one pasted prompt"), protocol.Working, 2*time.Minute, ""),
		card("m7", pick("窄侧栏下更新提示被遮挡（#11564）", "The update notice is hidden in a narrow sidebar (#11564)"), protocol.Done, 3*time.Hour, pick("修好了，PR #11580 已合并。", "Fixed; PR #11580 merged.")),
	}
	waiters := []protocol.Waiter{{WaiterID: "w_merge", TaskID: waitTask, Reason: reason, State: "armed", Kind: "check", EveryMs: 300_000,
		Check: &protocol.CheckSpec{Argv: []string{"gh", "pr", "view", "13279", "--repo", "nowledge-co/mem", "--json", "state"}}}}
	keeps := []protocol.KeepSheet{{ID: "k2", Title: "Nowledge Mem PR Babysitter", Life: "on", Run: "perItem", RoundsRun: 1197, Week: 300, Since: at(300 * time.Hour)}}
	if asAuto {
		sheet := protocol.KeepSheet{ID: "kp_602376c267", Title: wt.Title, Life: "on", Run: "same", RoundsRun: 11, TaskIDs: []string{waitTask}, Asks: 1,
			Wakes: []protocol.KeepWake{{Kind: "changes", Words: reason}}, NoEnd: true, Since: at(15 * time.Minute)}
		keeps = append(keeps, sheet)
		if app.S.KeepPages == nil {
			app.S.KeepPages = map[string]*protocol.KeepPage{}
		}
		app.S.KeepPages[sheet.ID] = &protocol.KeepPage{KeepSheet: sheet,
			Said:   pick("独立于本地连接器的云上问题。帮忙把这个问题梳理成一个 issue，这是 bridge + identity 的 gap/bug。", "A cloud issue, separate from local connectors. Turn this into an issue: it's a bridge + identity gap."),
			Rounds: []protocol.KeepRound{{At: at(15 * time.Minute), Woke: "change", WokeWhat: pick("#13279 的 Bazel 检查完成或自动合并", "#13279's Bazel check finishing or an auto-merge"), Spoke: "silent", State: "done", TaskID: waitTask}}}
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: cards, Keeps: keeps, Waiters: waiters}})
	tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.SetDark(dark)
	return app, tt
}

func twSettle(tt *ui.Tester) {
	for i := 0; i < 6; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
}

// A task the home sends with no Auto is its own row beside an opened task and
// opens itself; only a real Auto's own task is folded under it (D542, D966 (9)).
func TestTaskWaitRowIsTheTask(t *testing.T) {
	app, tt := taskWaitApp(t, i18n.ZH, 1400, false, false)
	app.OpenTask("m2")
	twSettle(tt)
	if k := app.keepOfTask(waitTask); k != "" {
		t.Fatalf("a task with no Auto names one: %s", k)
	}
	if app.keepHidden()[waitTask] {
		t.Fatal("a waiting task with no Auto is hidden from the rail")
	}
	if !hasText(tt, "修复 Dots 的 Bridge 接入和联系人查询问题") {
		t.Fatalf("the waiting task has no row beside the opened task: %q", tt.Texts())
	}
	app.OpenTask(waitTask)
	twSettle(tt)
	if app.oh.keep.open != "" || app.TaskID != waitTask {
		t.Fatalf("its row opened %q / %q, not the task", app.oh.keep.open, app.TaskID)
	}
	// The same task inside an Auto (what the home sent before the fix) is that Auto's.
	app2, _ := taskWaitApp(t, i18n.ZH, 1400, false, true)
	if app2.keepOfTask(waitTask) != "kp_602376c267" {
		t.Fatal("a real Auto's own task no longer names its Auto")
	}
}

// DUCTER_TASKWAIT_SHOTS=<dir> go test ./internal/views -run TaskWaitShots
func TestTaskWaitShots(t *testing.T) {
	dir := os.Getenv("DUCTER_TASKWAIT_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_TASKWAIT_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				paper := map[bool]string{false: "light", true: "dark"}[dark]
				for _, before := range []bool{true, false} {
					app, tt := taskWaitApp(t, lang, w, dark, before)
					app.OpenTask("m2")
					twSettle(tt)
					// The row's click: D542's rail rule, as taskRow runs it.
					if k := app.keepOfTask(waitTask); k != "" {
						app.openKeep(k)
					} else {
						app.OpenTask(waitTask)
					}
					twSettle(tt)
					name := map[bool]string{true: "before", false: "after"}[before]
					f, err := os.Create(filepath.Join(dir, fmt.Sprintf("%s-%s-%d-%s.png", name, lang, w, paper)))
					if err != nil {
						t.Fatal(err)
					}
					_ = png.Encode(f, tt.Image())
					f.Close()
				}
			}
		}
	}
}
