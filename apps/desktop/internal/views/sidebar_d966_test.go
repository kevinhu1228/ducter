package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// authorSidebar is the author's Tasks (authorTasks) arranged as the canvas shows
// them: the release pinned, a group of their own, a to-do.
func authorSidebar(t *testing.T, w int, dark bool) (*App, *ui.Tester) {
	t.Helper()
	app, tt := authorTasks(t, w, dark)
	oh := *app.S.OnHand
	oh.Groups = []protocol.TaskGroup{{ID: "g1", Name: "Mem 发版", Order: "side_by_side", By: "you", Persona: "default",
		Members: []protocol.GroupMember{{TaskID: "s2"}, {TaskID: "s3"}}}}
	oh.Sidebar = &protocol.SidebarView{
		Pins:  []protocol.SidebarRef{{Kind: "task", ID: "s1"}, {Kind: "keep", ID: "k5"}},
		Order: map[string][]string{},
		Todos: []protocol.SidebarTodo{{ID: "td1", Text: "回 Dylan 关于 Bridge 命名的邮件", At: app.Now().Add(-time.Hour).UTC().Format(time.RFC3339Nano)}},
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	return app, tt
}

func sbSettle(tt *ui.Tester) {
	for i := 0; i < 6; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
}

// D966: the parts are the person's: 置顶, 最近, their group, the project;
// an Auto's rounds are no rows. D1154: what the person pinned stands first, then what is on its way (D1122).
func TestSidebarParts(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	sbSettle(tt)
	parts := app.sidebarParts(app.S.Board())
	var keys []string
	where := map[string]string{}
	for _, p := range parts {
		keys = append(keys, p.key)
		for _, r := range p.rows {
			where[r.ref.ID] = p.key
		}
	}
	if got := strings.Join(keys, ","); got != "pinned,inprogress,recent,group:g1,project:github.com/nowledge-co/mem" {
		t.Fatalf("parts %s", got)
	}
	for id, want := range map[string]string{"s1": "pinned", "k5": "pinned", "s2": "group:g1", "s3": "group:g1", "td1": "recent", "m1": "inprogress", "m4": "project:github.com/nowledge-co/mem"} {
		if where[id] != want {
			t.Errorf("%s stands in %q, want %q", id, where[id], want)
		}
	}
	if _, ok := where["r03"]; ok {
		t.Errorf("an Auto's round is a row")
	}
	// The project's open rows come before its finished ones.
	for _, p := range parts {
		seenDone := false
		for _, r := range p.rows {
			if r.done {
				seenDone = true
			} else if seenDone && p.key != "pinned" {
				t.Errorf("%s: an open row after a finished one", p.key)
			}
		}
	}
	// ⌘⇧] walks the sidebar's order.
	o := app.railOrder()
	if len(o) == 0 || o[0] != "s1" || o[1] != "m1" {
		t.Fatalf("walk order %v", o)
	}
}

// D966: an Auto row is one line unless it asks; between rounds it says no time (D1152: its page and the board do).
func TestSidebarAutoRows(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	sbSettle(tt)
	for _, p := range app.sidebarParts(app.S.Board()) {
		for _, r := range p.rows {
			if r.keep == nil {
				continue
			}
			_, right, second, _ := app.sbRowWords(r)
			if second != "" {
				t.Errorf("%s has a second line %q while it asks nothing", r.keep.Title, second)
			}
			if r.keep.ID == "k1" && right != "" {
				t.Errorf("the hourly Auto's right-hand words %q", right)
			}
		}
	}
	oh := *app.S.OnHand
	oh.Keeps = append([]protocol.KeepSheet(nil), oh.Keeps...)
	oh.Keeps[1].Asks = 2
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	app.Route = RouteOnHand
	sbSettle(tt)
	if !hasText(tt, "2 个待你处理") {
		t.Fatalf("an asking Auto says so: %q", tt.Texts())
	}
}

// D966: no heads while there is one kind of thing; never 它说 in a row.
func TestSidebarHeadsAndWords(t *testing.T) {
	if sbHeads([]sbPart{{key: "recent"}}) || !sbHeads([]sbPart{{key: "recent"}, {key: "auto"}}) {
		t.Fatal("heads")
	}
	app, tt := authorSidebar(t, 1400, false)
	app.OpenTask("m1")
	sbSettle(tt)
	if hasTextLike(tt.Texts(), "它说：") {
		t.Fatalf("a sidebar row says 它说: %q", tt.Texts())
	}
	for _, w := range []string{"置顶", "最近", "Mem 发版", "mem", "Auto", "回 Dylan 关于 Bridge 命名的邮件"} {
		if !hasTextLike(tt.Texts(), w) {
			t.Errorf("no %q in the sidebar", w)
		}
	}
}

// D966: pinning, ordering and to-dos go to the home as sidebar frames; a
// group by ⇧G as task_group make; ⌃⌘S folds the sidebar beside a task.
func TestSidebarFrames(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	app.OpenTask("m2")
	sbSettle(tt)
	// Typing in the task's composer is typing, never a sidebar key.
	app.FocusComposer()
	sbSettle(tt)
	tt.Key(ui.Shift, ui.KeyP)
	sbSettle(tt)
	for _, f := range sent {
		if _, ok := f.(protocol.SidebarFrame); ok {
			t.Fatalf("⇧P in the composer pinned: %v", sent)
		}
	}
	app.focusOut(tt)
	tt.Key(ui.Shift, ui.KeyP)
	sbSettle(tt)
	tt.Key(ui.Shift, ui.KeyG)
	sbSettle(tt)
	tt.Key(ui.Alt, ui.KeyDown)
	sbSettle(tt)
	var ops []string
	for _, f := range sent {
		switch x := f.(type) {
		case protocol.SidebarFrame:
			ops = append(ops, "sidebar:"+x.Op)
		case protocol.TaskGroupFrame:
			ops = append(ops, "group:"+x.Op)
		}
	}
	// D1036: the new group shows at once with the task alone in it, so ⌥↓ has nowhere to move it.
	if got := strings.Join(ops, ","); got != "sidebar:pin,group:make" {
		t.Fatalf("frames %s", got)
	}
	tt.Key(ui.Ctrl|ui.Cmd, ui.KeyS)
	sbSettle(tt)
	if r, _ := app.sidePanes(1400, false); r {
		t.Fatal("⌃⌘S left the sidebar beside the task")
	}
}

// D966: a row dragged onto another makes a group; between rows it keeps the order.
func TestSidebarDrag(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	app.OpenTask("m1")
	sbSettle(tt)
	from, ok1 := tt.Find("研究一次提示连接所有本地 AI 的可行性")
	to, ok2 := tt.Find("调研 agent 接入 X、Reddit、HN 的正规方式")
	if !ok1 || !ok2 {
		t.Skipf("rows not found: %q", tt.Texts())
	}
	x, y := from.X+20, from.Y+from.H/2
	ty := to.Y + to.H/2
	tt.Press(x, y)
	tt.Frame()
	for i := 1; i <= 6; i++ {
		tt.Move(x, y+(ty-y)*float32(i)/6)
		tt.Frame()
	}
	tt.Release(x, ty)
	sbSettle(tt)
	var made bool
	for _, f := range sent {
		if g, ok := f.(protocol.TaskGroupFrame); ok && g.Op == "make" && len(g.TaskIDs) == 2 {
			made = true
		}
	}
	if !made {
		t.Fatalf("a drop onto a row made no group: %v", sent)
	}
}

// DUCTER_SIDEBAR_SHOTS=<dir> go test ./internal/views -run SidebarShots
func TestSidebarShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	write := func(tt *ui.Tester, name string, crop image.Rectangle) {
		img := tt.Image()
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if crop.Empty() {
			_ = png.Encode(f, img)
			return
		}
		_ = png.Encode(f, img.SubImage(crop))
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				paper := map[bool]string{false: "light", true: "dark"}[dark]
				tag := fmt.Sprintf("%s-%d-%s", lang, w, paper)
				app, tt := authorSidebar(t, w, dark)
				app.L = i18n.New(lang)
				app.Route = RouteOnHand
				sbSettle(tt)
				write(tt, "overview-"+tag, image.Rectangle{})
				app.OpenTask("m1")
				sbSettle(tt)
				write(tt, "opened-"+tag, image.Rectangle{})
				if w == 1400 {
					tt.SetScale(2)
					sbSettle(tt)
					write(tt, "corner-top-"+tag+"-2x", image.Rect(0, 0, 340*2, 260*2))
					write(tt, "corner-foot-"+tag+"-2x", image.Rect(0, 640*2, 340*2, 900*2))
					tt.SetScale(1)
				}
			}
		}
	}
}

// DUCTER_SIDEBAR_SHOTS=<dir> go test ./internal/views -run SidebarStateShots: the States board on the Mac.
func TestSidebarStateShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	dir = filepath.Join(dir, "states")
	_ = os.MkdirAll(dir, 0o755)
	side := image.Rect(0, 0, 300, 900)
	write := func(tt *ui.Tester, name string, crop image.Rectangle) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		img := tt.Image()
		if crop.Empty() {
			_ = png.Encode(f, img)
			return
		}
		_ = png.Encode(f, img.SubImage(crop))
	}
	for _, dark := range []bool{false, true} {
		paper := map[bool]string{false: "light", true: "dark"}[dark]
		// Nothing yet: one task, no heads.
		{
			app, _ := iaApp(t, i18n.ZH)
			app.LocaleFixed, app.S.Welcomed = true, true
			now := time.Now().UTC().Format(time.RFC3339Nano)
			app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{TaskID: "a", Persona: "default", Title: "帮我把这周要做的事理一理", Harness: "claude-code", Attention: protocol.Working, OpenedAt: now, UpdatedAt: now}}}})
			tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			tt.SetDark(dark)
			app.OpenTask("a")
			sbSettle(tt)
			write(tt, "one-task-"+paper, side)
		}
		app, tt := authorSidebar(t, 1400, dark)
		var sent []any
		app.Send = func(f any) error { sent = append(sent, f); return nil }
		app.OpenTask("m1")
		sbSettle(tt)
		write(tt, "rest-"+paper, side)
		// Drag: a row held over another shows the drop ring.
		from, _ := tt.Find("研究一次提示连接所有本地 AI 的可行性")
		to, _ := tt.Find("调研 agent 接入 X、Reddit、HN 的正规方式")
		x, y, ty := from.X+20, from.Y+from.H/2, to.Y+to.H/2
		tt.Press(x, y)
		tt.Frame()
		for i := 1; i <= 5; i++ {
			tt.Move(x, y+(ty-y)*float32(i)/5)
			tt.Frame()
			tt.Frame()
			write(tt, fmt.Sprintf("drag-%d-%s", i, paper), image.Rect(0, 280, 300, 460))
		}
		tt.Release(x, ty)
		sbSettle(tt)
		// The group it made arrives: its name opens in place, filled with the guess.
		oh := *app.S.OnHand
		oh.Groups = append(append([]protocol.TaskGroup(nil), oh.Groups...), protocol.TaskGroup{ID: "g2", Name: "调研 agent 接入 X、Reddit、HN 的正规方式", By: "you", Persona: "default",
			Members: []protocol.GroupMember{{TaskID: "s7"}, {TaskID: "s4"}}})
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
		sbSettle(tt)
		write(tt, "group-named-"+paper, side)
		app.oh.groupRename = ""
		// An Auto asking, one paused, one ended.
		oh = *app.S.OnHand
		oh.Keeps = append([]protocol.KeepSheet(nil), oh.Keeps...)
		oh.Keeps[1].Asks = 2
		oh.Keeps[2].Life = "paused"
		oh.Keeps[3].Life = "stopped"
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
		sbSettle(tt)
		tt.Scroll(100, 500, 0, 800)
		sbSettle(tt)
		write(tt, "autos-"+paper, side)
		// A to-do written in place.
		app.oh.sb.todoAdd, app.oh.sb.todoDraft = "recent", "给 Siwei 回 rc 的结论"
		tt.Scroll(100, 300, 0, -2000)
		sbSettle(tt)
		write(tt, "todo-add-"+paper, side)
		app.oh.sb.todoAdd = ""
		// The first pin says its one line, once.
		oh = *app.S.OnHand
		oh.Sidebar = &protocol.SidebarView{}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
		app.oh.sb.tipSeen = false
		sbSettle(tt)
		tt.Key(ui.Shift, ui.KeyP)
		tt.Frame()
		tt.Advance(300 * time.Millisecond)
		tt.Frame()
		write(tt, "first-pin-"+paper, image.Rectangle{})
	}
	// Long titles in English, at 1000 beside the board.
	app, tt := authorSidebar(t, 1000, false)
	app.L = i18n.New(i18n.EN)
	app.Route = RouteOnHand
	sbSettle(tt)
	write(tt, "long-en-1000", image.Rect(0, 0, 280, 900))
}

// focusOut takes the keyboard from any field (a click on the task's empty page).
func (a *App) focusOut(tt *ui.Tester) {
	tt.ClickAt(900, 500)
	sbSettle(tt)
}

// D966: the sidebar's Find is the shared find field; a click opens 找什么都行, and Esc
// closes it for good (the field never takes the keyboard back and reopens it).
func TestSidebarFindOpensSwitcher(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	app.Route = RouteOnHand
	sbSettle(tt)
	f, ok := tt.Find("⌘K")
	if !ok {
		t.Fatalf("no ⌘K in the find field: %q", tt.Texts())
	}
	tt.ClickAt(f.X-80, f.Y+f.H/2)
	sbSettle(tt)
	if !app.oh.sw {
		t.Fatal("a click on Find did not open 找什么都行")
	}
	tt.Key(0, ui.KeyEscape)
	sbSettle(tt)
	sbSettle(tt)
	if app.oh.sw {
		t.Fatal("找什么都行 opened again after Esc")
	}
}

// DUCTER_SIDEBAR_SHOTS=<dir> go test ./internal/views -run SidebarPolishShots: the review's retake.
func TestSidebarPolishShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	dir = filepath.Join(dir, "polish")
	_ = os.MkdirAll(dir, 0o755)
	write := func(tt *ui.Tester, name string, crop image.Rectangle) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		img := tt.Image()
		if crop.Empty() {
			_ = png.Encode(f, img)
			return
		}
		_ = png.Encode(f, img.SubImage(crop))
	}
	for _, s := range []struct {
		lang i18n.Lang
		w    int
		dark bool
	}{{i18n.ZH, 1400, false}, {i18n.ZH, 1400, true}, {i18n.EN, 1000, false}} {
		tag := fmt.Sprintf("%s-%d-%s", s.lang, s.w, map[bool]string{false: "light", true: "dark"}[s.dark])
		app, tt := authorSidebar(t, s.w, s.dark)
		app.L = i18n.New(s.lang)
		for _, route := range []string{"overview", "opened"} {
			if route == "overview" {
				app.Route = RouteOnHand
			} else {
				app.OpenTask("m1")
			}
			sbSettle(tt)
			write(tt, route+"-"+tag, image.Rectangle{})
			tt.SetScale(2)
			sbSettle(tt)
			write(tt, route+"-top-"+tag+"-2x", image.Rect(0, 60*2, 300*2, 200*2))
			write(tt, route+"-foot-"+tag+"-2x", image.Rect(0, 720*2, 300*2, 900*2))
			tt.SetScale(1)
		}
	}
}

// A part's chevron folds it at once: the home's sidebar answers a round trip
// later (a second or more to a home far away), and before, a click seemed to
// do nothing and a second one undid the first. The home's no puts it back.
func TestSidebarFoldAtOnce(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	app.OpenTask("s1")
	sbSettle(tt)
	const todo = "回 Dylan 关于 Bridge 命名的邮件"
	if !hasText(tt, todo) {
		t.Fatalf("最近's to-do isn't shown: %q", tt.Texts())
	}
	head, ok := tt.Find("最近")
	if !ok {
		t.Fatal("no 最近 head")
	}
	tt.ClickAt(head.X-14, head.Y+head.H/2)
	sbSettle(tt)
	if len(sent) == 0 {
		t.Fatal("the chevron sent nothing")
	}
	if f, ok := sent[len(sent)-1].(protocol.SidebarFrame); !ok || f.Op != "fold" || f.Section != "recent" {
		t.Fatalf("the chevron sent %#v", sent[len(sent)-1])
	}
	if hasText(tt, todo) {
		t.Fatal("最近 didn't fold before the home answered")
	}
	// The home agrees (its answer names the change, then its On hand holds it): still folded,
	// and nothing is held ahead on this Mac any more (D1036).
	app.Receive(protocol.ServerFrame{T: "sidebar_result", OK: true, ClientID: sent[len(sent)-1].(protocol.SidebarFrame).ClientID})
	oh := *app.S.OnHand
	sv := *oh.Sidebar
	sv.Folded = []string{"recent"}
	oh.Sidebar = &sv
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	sbSettle(tt)
	if hasText(tt, todo) || len(app.ahead) != 0 {
		t.Fatalf("after the home agreed: shown=%v ahead=%v", hasText(tt, todo), app.ahead)
	}
	// Unfold, and the home says no: back as the home has it, said once.
	tt.ClickAt(head.X-14, head.Y+head.H/2)
	sbSettle(tt)
	if f, ok := sent[len(sent)-1].(protocol.SidebarFrame); !ok || f.Op != "unfold" {
		t.Fatalf("the second click sent %#v", sent[len(sent)-1])
	}
	if !hasText(tt, todo) {
		t.Fatal("最近 didn't open before the home answered")
	}
	cid := sent[len(sent)-1].(protocol.SidebarFrame).ClientID
	f, err := protocol.DecodeServerFrame([]byte(`{"t":"sidebar_result","ok":false,"clientId":"` + cid + `","error":"That part isn't in the sidebar."}`))
	if err != nil {
		t.Fatalf("sidebar_result isn't decoded: %v", err)
	}
	app.Receive(f)
	sbSettle(tt)
	if hasText(tt, todo) {
		t.Fatal("a refused unfold stayed open")
	}
	if !hasText(tt, "任务栏没改成，已按原来的样子放回。") {
		t.Fatalf("the refusal wasn't said: %q", tt.Texts())
	}
}

// An Auto's page is asked once and waited for: a far home answers a second or more later, and an
// ask every 1.5 s piled page after page on a slow link (the author's first open of an Auto took
// long, 2026-12-14). An unanswered ask is asked again after keepAskWait; the pointer resting on an
// Auto's row asks its page ahead.
func TestKeepPageAskedOnce(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	asks := func(id string) int {
		n := 0
		for _, f := range sent {
			if k, ok := f.(protocol.KeepReq); ok && k.ID == id {
				n++
			}
		}
		return n
	}
	app.OpenTask("s1")
	sbSettle(tt)
	// The pointer on another Auto's row asks its page ahead, once.
	row, ok := tt.Find("Mem release")
	if !ok {
		t.Fatal("k5's row isn't in the sidebar")
	}
	tt.Move(row.X+row.W/2, row.Y+row.H/2)
	sbSettle(tt)
	tt.Move(row.X+row.W/2+2, row.Y+row.H/2)
	sbSettle(tt)
	if n := asks("k5"); n != 1 {
		t.Fatalf("hovering k5's row asked %d times, want 1", n)
	}
	app.openKeep("k1")
	for i := 0; i < 20; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if n := asks("k1"); n != 1 {
		t.Fatalf("asked %d times while the first ask was on its way", n)
	}
	// Unanswered past keepAskWait: asked again, once.
	app.oh.keep.askedAt = time.Now().Add(-keepAskWait - time.Second)
	sbSettle(tt)
	if n := asks("k1"); n != 2 {
		t.Fatalf("asked %d times after the wait, want 2", n)
	}
	// The answer: no more asks while nothing changes.
	app.Receive(protocol.ServerFrame{T: "keep_result", ID: "k1", Keep: &protocol.KeepPage{KeepSheet: *app.keepSheetByID("k1")}})
	app.oh.keep.askedAt = time.Now().Add(-time.Hour)
	sbSettle(tt)
	if n := asks("k1"); n != 2 {
		t.Fatalf("asked again after the answer: %d", n)
	}
	// Its sheet changes: asked once more.
	oh := *app.S.OnHand
	ks := append([]protocol.KeepSheet(nil), oh.Keeps...)
	ks[0].Asks = 1
	oh.Keeps = ks
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	sbSettle(tt)
	if n := asks("k1"); n != 3 {
		t.Fatalf("a changed sheet asked %d times in all, want 3", n)
	}
}
