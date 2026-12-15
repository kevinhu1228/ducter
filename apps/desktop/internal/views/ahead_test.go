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

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1036: a to-do written in the sidebar shows in the frame it is written, before the home has
// answered; the home's yes and its next On hand leave one row, never two; a change the home never
// answers goes back after aheadWait, said once.
func TestTodoShowsAtOnce(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	app.Now = tt.Now
	app.S.Welcomed, app.Status = true, client.Connected
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	app.OpenTask("s1")
	sbSettle(tt)
	app.sbSend(protocol.SidebarFrame{Op: "todo_add", Text: "问 Dylan 要发版说明"})
	app.aheadShow()
	sbSettle(tt)
	if !hasText(tt, "问 Dylan 要发版说明") {
		t.Fatalf("the new to-do waited for the home: %q", tt.Texts())
	}
	one := strings.Count(strings.Join(tt.Texts(), "\n"), "问 Dylan 要发版说明") // one row's texts
	f := sent[len(sent)-1].(protocol.SidebarFrame)
	if f.T != "sidebar" || f.ClientID == "" {
		t.Fatalf("the frame went out as %#v", f)
	}
	// The home says yes, then its On hand holds the to-do under its own id: one row.
	app.Receive(protocol.ServerFrame{T: "sidebar_result", OK: true, ClientID: f.ClientID})
	oh := *app.S.OnHand
	sv := *app.homeSidebar
	sv.Todos = append(sv.Todos[:len(sv.Todos):len(sv.Todos)], protocol.SidebarTodo{ID: "td2", Text: "问 Dylan 要发版说明", At: tt.Now().UTC().Format(time.RFC3339Nano)})
	oh.Sidebar = &sv
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	sbSettle(tt)
	if n := strings.Count(strings.Join(tt.Texts(), "\n"), "问 Dylan 要发版说明"); n != one || len(app.ahead) != 0 {
		t.Fatalf("after the home held it: %d rows, %d ahead", n, len(app.ahead))
	}
	// A change the home never answers goes back, said once.
	app.sbSend(protocol.SidebarFrame{Op: "todo_add", Text: "这一条没有回音"})
	app.aheadShow()
	sbSettle(tt)
	if !hasText(tt, "这一条没有回音") {
		t.Fatal("the second to-do didn't show at once")
	}
	tt.Advance(aheadWait + time.Second)
	sbSettle(tt)
	if hasText(tt, "这一条没有回音") || len(app.ahead) != 0 {
		t.Fatalf("an unanswered change stayed: %q", tt.Texts())
	}
	if !hasText(tt, "任务栏没改成，已按原来的样子放回。") {
		t.Fatalf("taking it back wasn't said: %q", tt.Texts())
	}
}

// D1036: a group made by dragging shows at once, and the home's no takes it apart again.
func TestGroupShowsAtOnce(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	app.Now = tt.Now
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	app.groupSend(protocol.TaskGroupFrame{Op: "make", Name: "周五要发的", TaskIDs: []string{"s1"}})
	app.aheadShow()
	if g := app.S.OnHand.Groups; len(g) != 2 || g[1].Name != "周五要发的" || len(g[1].Members) != 1 {
		t.Fatalf("groups shown: %#v", g)
	}
	cid := sent[len(sent)-1].(protocol.TaskGroupFrame).ClientID
	app.Receive(protocol.ServerFrame{T: "task_group_result", OK: false, ClientID: cid})
	if g := app.S.OnHand.Groups; len(g) != 1 {
		t.Fatalf("a refused group stayed: %#v", g)
	}
}

// D1036: the person's arrangement goes through ahead.go: a sidebar or task_group frame built
// anywhere else would wait for the home again (the D715 guard's way).
func TestArrangementGoesAhead(t *testing.T) {
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	files, _ := filepath.Glob(filepath.Join(dir, "*.go"))
	for _, path := range files {
		base := filepath.Base(path)
		if strings.HasSuffix(base, "_test.go") || base == "ahead.go" {
			continue
		}
		b, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		for i, line := range strings.Split(string(b), "\n") {
			for _, bad := range []string{`T: "sidebar"`, `T: "task_group"`, `"task_group", `} {
				if strings.Contains(line, bad) {
					t.Errorf("%s:%d sends an arrangement change outside ahead.go (D1036): use sbSend / groupSend", base, i+1)
				}
			}
		}
	}
}

// DUCTER_SIDEBAR_SHOTS=<dir> go test ./internal/views -run TapShowsShots: D1036's review shots.
func TestTapShowsShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	dir = filepath.Join(dir, "d1036")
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
	}{{i18n.ZH, 1400, false}, {i18n.ZH, 1150, true}, {i18n.EN, 1000, false}} {
		tag := fmt.Sprintf("%s-%d-%s", s.lang, s.w, map[bool]string{false: "light", true: "dark"}[s.dark])
		app, tt := authorSidebar(t, s.w, s.dark)
		app.L = i18n.New(s.lang)
		app.Now = tt.Now
		app.S.Welcomed, app.Status = true, client.Connected
		app.Send = func(any) error { return nil }
		app.Route = RouteOnHand
		sbSettle(tt)
		write(tt, "1-overview-"+tag, image.Rectangle{})
		tt.SetScale(2)
		sbSettle(tt)
		write(tt, "1-top-"+tag+"-2x", image.Rect(0, 0, 320*2, 200*2))
		tt.SetScale(1)
		// New task with words: Start, Cancel, Keep for later.
		app.OpenNewTask(nil)
		app.nt.words = map[i18n.Lang]string{i18n.ZH: "下周三前把 Wrapped 的发布文案定稿", i18n.EN: "Finalize the Wrapped launch copy by next Wednesday"}[s.lang]
		sbSettle(tt)
		write(tt, "2-newtask-"+tag, image.Rectangle{})
		// Keep for later: the to-do is in the sidebar in the same frame.
		app.KeepAsTodo()
		app.aheadShow()
		tt.Frame()
		write(tt, "3-kept-"+tag, image.Rectangle{})
		// A to-do clicked opens New task filled, with no Keep for later.
		app.OpenNewTaskFromTodo("td1", "回 Dylan 关于 Bridge 命名的邮件")
		sbSettle(tt)
		write(tt, "4-from-todo-"+tag, image.Rectangle{})
		app.nt.open = false
	}
}
