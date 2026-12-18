package views

import (
	"image"
	"image/png"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// sbSent collects the frames the sidebar sends.
func sbSent(app *App) *[]any {
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	return &sent
}

func sbHover(t *testing.T, tt *ui.Tester, label string) {
	t.Helper()
	r, ok := tt.Find(label)
	if !ok {
		t.Fatalf("no %q on screen", label)
	}
	tt.Move(r.X+r.W/2, r.Y+r.H/2)
	tt.Frame()
}

// D1023: every head and row shows its ⋯ under the pointer, holding what its right-click holds.
func TestSidebarMoreIsVisible(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	_ = sbSent(app)
	app.OpenTask("m1")
	sbSettle(tt)
	head := app.tp("sidebar.more.of", "Mem 发版")
	if _, ok := tt.Find(head); ok {
		t.Fatal("the head's ⋯ shows before the pointer is there")
	}
	sbHover(t, tt, "Mem 发版")
	if err := tt.Click(head); err != nil {
		t.Fatalf("the group's ⋯: %v", err)
	}
	got := tt.Menu()
	for _, w := range []string{app.L.T("group.rename"), app.L.T("group.ungroup")} {
		if !slices.Contains(got, w) {
			t.Errorf("group menu %q lacks %q", got, w)
		}
	}
	tt.Key(0, ui.KeyEscape)
	tt.Frame()

	x := app.S.Task("s2")
	title := x.Title()
	sbHover(t, tt, shortTitle(title))
	more := ""
	for _, a := range tt.AccessAll() {
		if strings.HasSuffix(a.Name, "的更多操作") && a.Name != head && strings.Contains(a.Name, string([]rune(title)[:6])) {
			more = a.Name
		}
	}
	if more == "" {
		t.Fatal("the row's ⋯ is not there under the pointer")
	}
	if err := tt.Click(more); err != nil {
		t.Fatal(err)
	}
	got = tt.Menu()
	if !slices.Contains(got, app.L.T("sidebar.task.rename")) {
		t.Errorf("task menu %q lacks rename", got)
	}
	if !finished(x) && !slices.Contains(got, app.L.T("task.action.drop")) {
		t.Errorf("task menu %q lacks cancel task", got)
	}
}

// D1023: a field opened in place always closes: ✕ and Esc leave things as they were,
// a press elsewhere keeps what was written, an empty one just closes.
func TestSidebarFieldsClose(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	sent := sbSent(app)
	app.OpenTask("m1")
	sbSettle(tt)
	todoAdds := func() int {
		n := 0
		for _, f := range *sent {
			if s, ok := f.(protocol.SidebarFrame); ok && s.Op == "todo_add" {
				n++
			}
		}
		return n
	}
	open := func() {
		app.oh.sb.todoAdd, app.oh.sb.todoDraft = "group:g1", ""
		tt.Frame()
		tt.Frame()
	}
	// ✕
	open()
	if err := tt.Click(app.L.T("sidebar.field.cancel")); err != nil {
		t.Fatalf("no ✕ on the field: %v", err)
	}
	tt.Frame()
	if app.oh.sb.todoAdd != "" || todoAdds() != 0 {
		t.Fatalf("✕ left it open (%q) or sent %d", app.oh.sb.todoAdd, todoAdds())
	}
	// Empty, a press elsewhere: closes, sends nothing.
	open()
	tt.ClickAt(900, 500)
	tt.Frame()
	if app.oh.sb.todoAdd != "" || todoAdds() != 0 {
		t.Fatalf("an empty field stayed (%q) or sent %d", app.oh.sb.todoAdd, todoAdds())
	}
	// Written, Esc: nothing kept.
	open()
	tt.Type("买牛奶")
	tt.Frame()
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	if app.oh.sb.todoAdd != "" || todoAdds() != 0 {
		t.Fatalf("Esc kept it (%q, %d)", app.oh.sb.todoAdd, todoAdds())
	}
	// Written, a press elsewhere: kept.
	open()
	tt.Type("买牛奶")
	tt.ClickAt(900, 500)
	tt.Frame()
	if app.oh.sb.todoAdd != "" || todoAdds() != 1 {
		t.Fatalf("a press elsewhere lost the words (%q, %d)", app.oh.sb.todoAdd, todoAdds())
	}
}

// D1023: a task renamed from its row is its name everywhere (D285's mark).
func TestSidebarTaskRename(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	sent := sbSent(app)
	app.OpenTask("m1")
	sbSettle(tt)
	app.oh.sb.rename, app.oh.sb.nameDraft = "s2", ""
	tt.Frame()
	tt.Frame()
	tt.Type("发版前的检查")
	tt.Key(0, ui.KeyEnter)
	tt.Frame()
	var got *protocol.PastMarkReq
	for _, f := range *sent {
		if m, ok := f.(protocol.PastMarkReq); ok {
			got = &m
		}
	}
	if got == nil || got.TaskID != "s2" || got.Patch.Name == nil || *got.Patch.Name != "发版前的检查" {
		t.Fatalf("rename sent %#v", got)
	}
	if app.oh.sb.rename != "" {
		t.Error("the field stayed open")
	}
}

// TestSidebarD1023Shots writes the ⋯ under the pointer, its menus and a field with its ✕,
// zh and en, light and dark (DUCTER_SIDEBAR_SHOTS=<dir>).
func TestSidebarD1023Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	write := func(tt *ui.Tester, name string, crop image.Rectangle) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		_ = png.Encode(f, tt.Image().SubImage(crop))
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			tag := map[i18n.Lang]string{i18n.ZH: "zh", i18n.EN: "en"}[lang] + "-" + map[bool]string{false: "light", true: "dark"}[dark]
			app, tt := authorSidebar(t, 1150, dark)
			app.L = i18n.New(lang)
			_ = sbSent(app)
			app.OpenTask("m1")
			sbSettle(tt)
			side := image.Rect(0, 0, 340, 900)
			// The group's head under the pointer: + and ⋯.
			sbHover(t, tt, "Mem 发版")
			sbSettle(tt)
			write(tt, "head-hover-"+tag, side)
			_ = tt.Click(app.tp("sidebar.more.of", "Mem 发版"))
			sbSettle(tt)
			write(tt, "head-menu-"+tag, image.Rect(0, 0, 560, 900))
			tt.Key(0, ui.KeyEscape)
			// A task's row under the pointer: its ⋯ where the time was, then its menu.
			title := shortTitle(app.S.Task("s2").Title())
			sbHover(t, tt, title)
			sbSettle(tt)
			write(tt, "row-hover-"+tag, side)
			head := app.tp("sidebar.more.of", "Mem 发版")
			for _, a := range tt.AccessAll() {
				if a.Name != head && (strings.HasSuffix(a.Name, "的更多操作") || strings.HasPrefix(a.Name, "More for")) && strings.Contains(a.Name, string([]rune(title)[:6])) {
					_ = tt.Click(a.Name)
					break
				}
			}
			sbSettle(tt)
			write(tt, "row-menu-"+tag, image.Rect(0, 0, 560, 900))
			tt.Key(0, ui.KeyEscape)
			// A new to-do in the group: the field and its ✕.
			app.oh.sb.todoAdd = "group:g1"
			sbSettle(tt)
			tt.Type(map[i18n.Lang]string{i18n.ZH: "问 Siwei 发版时间", i18n.EN: "Ask Siwei when to release"}[lang])
			sbSettle(tt)
			write(tt, "todo-field-"+tag, side)
			tt.Key(0, ui.KeyEscape)
			sbSettle(tt)
			write(tt, "todo-esc-"+tag, side)
			// A task renamed in place.
			app.oh.sb.rename, app.oh.sb.nameDraft = "s2", app.S.Task("s2").Title()
			sbSettle(tt)
			write(tt, "rename-"+tag, side)
		}
	}
}
