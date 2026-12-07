package views

// D617 (D590's leftover): the opened task shows what memory brought into its first turn,
// under 「你交给它的事」: one muted line that unfolds into the memories' titles, each opens
// Settings › 记忆 on it, and 修正这条记忆 fixes it in place (D895, #529: D708's editor, D652's wait).
// Nothing shows when nothing was brought in. The web draws the same (apps/web/test/mem-seen.test.tsx).

import (
	"encoding/json"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

const memSeenJSON = `{"memory":"recall","recalled":[{"id":"mem_a1","title":"测试统一用假时钟","space":"personal-1","via":"preferences"},{"id":"mem_b2","title":"Weekly report goes to the product group","space":"team-7","via":"search"}]}`

// memSeenApp opens one task whose first turn was given two memories (or none).
func memSeenApp(t *testing.T, lang i18n.Lang, withRecalled, dark bool) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.Receive(protocol.ServerFrame{T: "settings", Settings: &protocol.Settings{Name: "小鸭", Language: string(lang), Memory: true, Notify: true, DefaultAfterMin: 30}, Mem: &protocol.MemView{State: "connected"}})
	const id = "t_mem"
	now := time.Now().UTC().Format(time.RFC3339Nano)
	evs := []protocol.LogEvent{
		protocol.NewEvent(1, now, "default", protocol.TaskStream(id), protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: id, Title: "Fix the flaky test", Harness: "claude-code", Place: protocol.Place{Kind: "none"}, Brief: "Make the scheduler test stable."}),
	}
	if withRecalled {
		evs = append(evs, protocol.NewEvent(2, now, "default", protocol.TaskStream(id), protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "system", From: "runner", Text: "recalled 2 from memory for the brief", Raw: json.RawMessage(memSeenJSON)}))
	}
	evs = append(evs, protocol.NewEvent(3, now, "default", protocol.TaskStream(id), protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: id, Attention: protocol.Done, Residency: "warm"}))
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	app.OpenTask(id)
	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: id, Events: evs})
	app.Local = hints.Open(t.TempDir())
	app.Local.SetAppearance(map[bool]string{false: "light", true: "dark"}[dark])
	app.T = theme.Pebble()
	if dark {
		app.T = theme.PebbleDark()
	}
	tt := ui.NewTesterWith(app.View, 1150, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetDark(dark)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	return app, tt, sent
}

func TestMemSeenUnderTheBrief(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		app, tt, sent := memSeenApp(t, lang, true, false)
		line := L.T("task.recalled.line", "2")
		if !hasText(tt, line) {
			t.Fatalf("%s: no %q in %q", lang, line, tt.Texts())
		}
		// Nothing is unfolded until the line is tapped.
		if hasText(tt, "测试统一用假时钟") {
			t.Errorf("%s: a title shows before the unfold", lang)
		}
		// Geometry at 1150: the line and every title stay on the page, the head and the rows
		// share one text edge, and the action is one right column past the titles.
		headRect, ok := tt.Find(line)
		if !ok || headRect.X+headRect.W > 1150 {
			t.Errorf("%s: the line runs past 1150: %#v", lang, headRect)
		}
		if err := tt.Click(line); err != nil {
			t.Fatalf("%s: clicking the line: %v", lang, err)
		}
		tt.Frame()
		for _, title := range []string{"测试统一用假时钟", "Weekly report goes to the product group"} {
			if !hasText(tt, title) {
				t.Fatalf("%s: no %q once unfolded: %q", lang, title, tt.Texts())
			}
			if r, ok := tt.Find(title); !ok || r.X+r.W > 1150 {
				t.Errorf("%s: %q runs past 1150: %#v", lang, title, r)
			}
		}
		wrong, ok := tt.Find(L.T("task.recalled.wrong"))
		if !ok || wrong.X+wrong.W > 1150 {
			t.Errorf("%s: the action runs past 1150: %#v", lang, wrong)
		}
		for _, title := range []string{"测试统一用假时钟", "Weekly report goes to the product group"} {
			r, ok := tt.Find(title)
			if !ok {
				t.Fatalf("%s: no %q for geometry", lang, title)
			}
			if r.X < headRect.X-1 || r.X > headRect.X+1 {
				t.Errorf("%s: %q starts at %.1f, the head at %.1f", lang, title, r.X, headRect.X)
			}
			if r.X+r.W > wrong.X+1 {
				t.Errorf("%s: %q runs into the action at %.1f", lang, title, wrong.X)
			}
		}
		// D895: 修正这条记忆 opens D708's editor on the row; nothing goes to the conversation.
		*sent = nil
		if err := tt.Click(L.T("task.recalled.wrong")); err != nil {
			t.Fatalf("%s: clicking Correct this memory: %v", lang, err)
		}
		tt.Frame()
		if app.memPage.taskFix == "" || app.memPage.taskFixText != "测试统一用假时钟" {
			t.Fatalf("%s: the editor didn't open on the row: %+v", lang, app.memPage)
		}
		if !hasText(tt, L.T("recall.fix.save")) || !hasText(tt, L.T("learned.cancel")) {
			t.Fatalf("%s: no 改好 / 取消 in the editor: %q", lang, tt.Texts())
		}
		app.memPage.taskFixText = "测试统一用假时钟和假机器"
		tt.Frame()
		if err := tt.Click(spoken(L, L.T("recall.fix.save"), "测试统一用假时钟")); err != nil {
			t.Fatalf("%s: clicking Done fixing: %v", lang, err)
		}
		tt.Frame()
		var fix *protocol.MemFix
		for _, f := range *sent {
			if _, ok := f.(protocol.Send); ok {
				t.Fatalf("%s: a message went to the conversation: %#v", lang, f)
			}
			if m, ok := f.(protocol.MemFix); ok {
				fix = &m
			}
		}
		if fix == nil || fix.ID != "mem_a1" || fix.Title != "测试统一用假时钟和假机器" || fix.Seq != 0 {
			t.Fatalf("%s: no mem_fix for the row: %#v", lang, *sent)
		}
		if app.Route == RouteConversation {
			t.Errorf("%s: the fix left the task", lang)
		}
		if !hasText(tt, L.T("mem.done.wait")) {
			t.Fatalf("%s: the row doesn't wait for Mem: %q", lang, tt.Texts())
		}
		// A refusal: the row as it was, with why.
		app.Receive(protocol.ServerFrame{T: "mem_done", MemDone: &protocol.MemDone{ID: "mem_a1", Op: "fix", OK: false, Why: "unreachable"}})
		tt.Frame()
		if !hasText(tt, memFailLine(app, "fix", "unreachable")) || !hasText(tt, L.T("task.recalled.wrong")) {
			t.Fatalf("%s: a refusal doesn't say why: %q", lang, tt.Texts())
		}
		// Mem took it: the row reads the new words with 你改过, and names the new memory.
		app.memFix("mem_a1", "测试统一用假时钟和假机器", "")
		app.Receive(protocol.ServerFrame{T: "mem_done", MemDone: &protocol.MemDone{ID: "mem_a1", Op: "fix", OK: true, Title: "测试统一用假时钟和假机器", NewID: "mem_a9"}})
		tt.Frame()
		if !hasText(tt, "测试统一用假时钟和假机器") || !hasText(tt, L.T("learned.fixed")) {
			t.Fatalf("%s: the fixed row doesn't read the new words: %q", lang, tt.Texts())
		}
		if got := app.memPage.fixedHere["mem_a1"]; got.ID != "mem_a9" {
			t.Errorf("%s: the row doesn't name the new memory: %+v", lang, got)
		}
		r, ok := tt.Find("测试统一用假时钟和假机器")
		if !ok || r.X+r.W > 1150 {
			t.Errorf("%s: the fixed title runs past 1150: %#v", lang, r)
		}
	}
}

func TestMemSeenNothingWhenNone(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		_, tt, _ := memSeenApp(t, lang, false, false)
		if hasText(tt, L.T("task.recalled.line", "0")) {
			t.Errorf("%s: a line shows with nothing brought in", lang)
		}
		if hasText(tt, L.T("task.recalled.wrong")) {
			t.Errorf("%s: Correct this memory shows with nothing brought in", lang)
		}
	}
}

// Shots: the Mac at 1000, 1150 and 1400, 2x, zh and en, light and dark: folded, unfolded, and the
// D895 row fixing in place (the editor, the wait, a refusal, fixed), each with a crop of the rows.
//
//	DUCTER_MEM_SEEN_SHOTS=$PWD/../../.shots/contrib/529/after/mac go test ./internal/views -run MemSeenShots
func TestMemSeenShots(t *testing.T) {
	dir := os.Getenv("DUCTER_MEM_SEEN_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_MEM_SEEN_SHOTS not set")
	}
	_ = os.MkdirAll(dir, 0o755)
	save := func(img image.Image, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		line := L.T("task.recalled.line", "2")
		for _, dark := range []bool{false, true} {
			th := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range []int{1000, 1150, 1400} {
				name := func(state string) string {
					return "mac-" + string(lang) + "-" + th + "-" + strconv.Itoa(w) + "-" + state
				}
				app, tt, _ := memSeenApp(t, lang, true, dark)
				tt.SetSize(w, 900)
				tt.SetDark(dark)
				tt.SetScale(2)
				tt.Frame()
				if err := tt.Click(line); err != nil {
					t.Fatal(err)
				}
				tt.Frame()
				shot := func(state string) {
					tt.Frame()
					tt.Frame()
					img := tt.Image()
					if w == 1150 {
						save(img, name(state))
					}
					if r, ok := tt.Find(line); ok {
						z := float32(img.Bounds().Dx()) / float32(w)
						save(cropShot(img, image.Rect(int((r.X-24)*z), int((r.Y-90)*z), int((r.X+680)*z), int((r.Y+210)*z))), name(state)+"-crop")
					}
				}
				shot("open")
				if err := tt.Click(L.T("task.recalled.wrong")); err != nil {
					t.Fatal(err)
				}
				shot("editing")
				app.memPage.taskFixText = "测试统一用假时钟和假机器"
				shot("edited")
				app.memPage.taskFix = ""
				app.memFix("mem_a1", "测试统一用假时钟和假机器", "")
				shot("waiting")
				app.Receive(protocol.ServerFrame{T: "mem_done", MemDone: &protocol.MemDone{ID: "mem_a1", Op: "fix", OK: false, Why: "unreachable"}})
				shot("refused")
				app.memFix("mem_a1", "测试统一用假时钟和假机器", "")
				app.Receive(protocol.ServerFrame{T: "mem_done", MemDone: &protocol.MemDone{ID: "mem_a1", Op: "fix", OK: true, Title: "测试统一用假时钟和假机器", NewID: "mem_a9"}})
				shot("fixed")
			}
		}
	}
}
