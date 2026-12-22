package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1092: the same rules as the web's focus-d1092.test.ts.
func TestFocusModel(t *testing.T) {
	g := func(id string, tasks ...string) protocol.TaskGroup {
		x := protocol.TaskGroup{ID: id, Name: id}
		for _, k := range tasks {
			x.Members = append(x.Members, protocol.GroupMember{TaskID: k})
		}
		return x
	}
	same := func(what string, got, want any) {
		t.Helper()
		if !reflect.DeepEqual(got, want) {
			t.Errorf("%s: %v, want %v", what, got, want)
		}
	}
	sv := &protocol.SidebarView{
		Pins:    []protocol.SidebarRef{{Kind: "keep", ID: "k"}, {Kind: "group", ID: "talk"}, {Kind: "task", ID: "solo"}, {Kind: "group", ID: "empty"}},
		Layouts: map[string][][]string{"talk": {{"a", "d"}, {"b"}}},
	}
	ds := desksOf(sv, []protocol.TaskGroup{g("talk", "a", "b", "c", "d"), g("empty")})
	if len(ds) != 2 {
		t.Fatalf("desks: %+v", ds)
	}
	same("the group's columns", ds[0].cols, [][]string{{"a", "d"}, {"b", "c"}})
	same("a pinned task", ds[1].cols, [][]string{{"solo"}})
	same("the desk of c", deskOf(ds, "c", "").key, "group:talk")
	if deskOf(ds, "elsewhere", "") != nil {
		t.Error("a task not pinned stands on a desk")
	}
	two := desksOf(&protocol.SidebarView{Pins: []protocol.SidebarRef{{Kind: "task", ID: "a"}, {Kind: "group", ID: "talk"}}}, []protocol.TaskGroup{g("talk", "a", "b")})
	same("its group's desk", deskOf(two, "a", "").key, "group:talk")
	same("the desk in front", deskOf(two, "a", "task:a").key, "task:a")
	same("never arranged", layCols(nil, []string{"a", "b", "c", "d"}), [][]string{{"a"}, {"b"}, {"c", "d"}})

	cols := [][]string{{"a", "d"}, {"b"}, {"c"}}
	same("three", shownCols(cols, 3, "d", []string{"a"}), []shownCol{{[]string{"a", "d"}, "d"}, {[]string{"b"}, "b"}, {[]string{"c"}, "c"}})
	same("two", shownCols(cols, 2, "a", []string{"b", "c"}), []shownCol{{[]string{"a", "d"}, "a"}, {[]string{"b", "c"}, "c"}})
	same("one", shownCols(cols, 1, "b", nil), []shownCol{{[]string{"a", "d", "b", "c"}, "b"}})

	pair := [][]string{{"a", "d"}, {"b"}}
	same("within", moveTab(pair, "a", tabTo{after: "d"}), [][]string{{"d", "a"}, {"b"}})
	same("across", moveTab(pair, "d", tabTo{before: "b"}), [][]string{{"a"}, {"d", "b"}})
	same("a column emptied", moveTab(pair, "b", tabTo{after: "a"}), [][]string{{"a", "b", "d"}})
	same("a new column", moveTab(pair, "d", tabTo{column: true}), [][]string{{"a"}, {"b"}, {"d"}})
	same("never past three", moveTab(cols, "d", tabTo{column: true}), cols)
	same("a lone tab to the end", moveTab(cols, "b", tabTo{column: true}), [][]string{{"a", "d"}, {"c"}, {"b"}})
	same("onto itself", moveTab(pair, "a", tabTo{before: "a"}), pair)
	same("untouched", pair, [][]string{{"a", "d"}, {"b"}})

	same("next", tabNeighbour(pair, "a"), "d")
	same("before", tabNeighbour(pair, "d"), "a")
	same("the column beside", tabNeighbour(pair, "b"), "a")
	same("none", tabNeighbour([][]string{{"x"}}, "x"), "")

	all := looksOf(true, true)
	same("⌘2", stepLook(all, "overview", 1), "list")
	same("no list", stepLook(looksOf(false, true), "overview", 1), "focus")
	same("past the end", stepLook(all, "focus", 1), "")
	same("⌘1", stepLook(all, "focus", -1), "list")
	same("before the first", stepLook(all, "overview", -1), "")
}

// focusApp is the web demo's desk (apps/web/demo-sidebar.ts DEMO_STATE=focus): a talk as three columns,
// a post, one task pinned alone, one dropped.
func focusApp(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Local = hints.Open(t.TempDir())
	app.Status = client.Connected
	app.LocaleFixed = true
	w := func(zh, en string) string {
		if lang == i18n.ZH {
			return zh
		}
		return en
	}
	now := time.Now().UTC()
	at := func(d time.Duration) string { return now.Add(-d).Format(time.RFC3339) }
	place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/talk", Branch: "ducter/talk", BaseBranch: "main"}
	card := func(id, title string, att protocol.Attention, ago time.Duration) protocol.TaskCard {
		return protocol.TaskCard{TaskID: id, Title: title, Persona: "default", Place: place, Harness: "claude-code", Model: "opus", Attention: att, OpenedAt: at(ago + time.Hour), UpdatedAt: at(ago)}
	}
	oh := &protocol.OnHand{
		Tasks: []protocol.TaskCard{
			card("t1", w("写大会分享的讲稿和幻灯片", "Write the talk's script and slides"), protocol.Working, 5*time.Minute),
			card("t2", w("准备现场演示", "Prepare the live demo"), protocol.NeedsYou, 20*time.Minute),
			card("t3", w("准备问答环节", "Prepare the Q&A"), protocol.Done, 26*time.Hour),
			card("t4", w("画封面图", "Draw the cover"), protocol.Done, 27*time.Hour),
			card("p1", w("写介绍文章", "Write the post"), protocol.Working, 9*time.Minute),
			card("p2", w("配文章的图", "Pictures for the post"), protocol.Done, 3*time.Hour),
			card("f1", w("专注视图", "The Focus view"), protocol.Working, 46*time.Minute),
			card("x1", w("旧的开场白", "The old opening"), protocol.Dropped, 5*time.Hour),
		},
		Groups: []protocol.TaskGroup{
			{ID: "talk", Name: w("12 月大会分享", "December talk"), Order: "side_by_side", By: "you", Persona: "default", Members: []protocol.GroupMember{{TaskID: "t1"}, {TaskID: "t2"}, {TaskID: "t3"}, {TaskID: "t4"}}},
			{ID: "post", Name: w("介绍文章", "The post"), Order: "side_by_side", By: "you", Persona: "default", Members: []protocol.GroupMember{{TaskID: "p1"}, {TaskID: "x1"}, {TaskID: "p2"}}},
		},
		Sidebar: &protocol.SidebarView{
			Pins:    []protocol.SidebarRef{{Kind: "group", ID: "talk"}, {Kind: "group", ID: "post"}, {Kind: "task", ID: "f1"}},
			Order:   map[string][]string{},
			Layouts: map[string][][]string{"talk": {{"t1", "t4"}, {"t2"}, {"t3"}}},
		},
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: oh})
	say := func(id, brief string, words ...string) {
		evs := []protocol.LogEvent{protocol.NewEvent(1, at(2*time.Hour), "default", "task:"+id, protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: id, Title: brief, Harness: "claude-code", Brief: brief})}
		for i, s := range words {
			evs = append(evs, protocol.NewEvent(int64(i+2), at(time.Hour), "default", "task:"+id, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "assistant", Text: s}))
		}
		app.Receive(protocol.ServerFrame{T: "task_history", TaskID: id, Events: evs})
	}
	say("t1", w("写大会分享的讲稿和幻灯片", "Write the talk's script and slides"),
		w("提纲列好了，一共五段：早上的十个会话、注意力花在了哪里、交出去要放心得下、现场演示、问答。每段 4 分钟左右。", "The outline has five parts: ten sessions in the morning, where attention goes, handing work over with trust, the live demo, questions. About 4 minutes each."),
		w("第三页改好了。接着在对第四页的时间，现在整场念下来大约 23 分钟，超了 3 分钟。", "Page three is redone. Timing page four next: a full read is about 23 minutes, 3 over."))
	say("t2", w("准备现场演示", "Prepare the live demo"),
		w("演示脚本能从头跑到尾。我建议主讲用录屏，现场只跑最后一步，这样网络不好也不会冷场。演示用录屏，还是全程现场跑？", "The script runs end to end. I suggest a recording for the main part and only the last step live. Show a recording, or run it all live?"))
	say("t3", w("准备问答环节", "Prepare the Q&A"), w("整理了 9 个可能被问到的问题，每个配一段一分钟以内的回答。", "Nine likely questions, each with an answer under a minute."))
	return app, sent
}

func focusTester(app *App, w int) *ui.Tester {
	tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	sbSettle(tt)
	return tt
}

// focusTabsSeen are the tabs drawn, left to right, with the chosen ones.
func focusTabsSeen(app *App) (cols map[int][]string) {
	cols = map[int][]string{}
	for _, s := range app.fc.tabs {
		cols[s.col] = append(cols[s.col], s.id)
	}
	return cols
}

func lastSidebar(sent *[]any, op string) *protocol.SidebarFrame {
	for i := len(*sent) - 1; i >= 0; i-- {
		if f, ok := (*sent)[i].(protocol.SidebarFrame); ok && f.Op == op {
			return &f
		}
	}
	return nil
}

func TestFocusViewAtWidths(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for w, want := range map[int]int{1600: 3, 1400: 2, 1100: 2, 1000: 1} {
			app, _ := focusApp(t, lang)
			app.setLook(lookFocus)
			tt := focusTester(app, w)
			got := focusTabsSeen(app)
			if len(got) != want {
				t.Errorf("%s %d: %d columns, want %d: %v", lang, w, len(got), want, got)
			}
			n := 0
			for _, s := range app.fc.tabs {
				n++
				if s.r.X < 0 || (len(got) > 1 && s.r.X+s.r.W > float32(w)+1) {
					t.Errorf("%s %d: tab %s is off the window: %+v", lang, w, s.id, s.r)
				}
				if s.r.H != 36 {
					t.Errorf("%s %d: tab %s is %v tall", lang, w, s.id, s.r.H)
				}
			}
			if n != 4 {
				t.Errorf("%s %d: %d tabs, want 4", lang, w, n)
			}
			tt.Frame()
		}
	}
}

// ⌘2 goes on, ⌘1 comes back; the way of looking and the desk stay on this Mac.
func TestFocusKeysAndMemory(t *testing.T) {
	app, _ := focusApp(t, i18n.ZH)
	app.Route = RouteOnHand
	tt := focusTester(app, 1600)
	key := func(m ui.Modifiers, k ui.Key) { tt.Key(m, k); sbSettle(tt) }
	key(ui.Cmd, ui.Key2)
	if app.deskNow() == nil || app.TaskID != "t1" || app.Local.BoardMode() != "focus" {
		t.Fatalf("⌘2 from the overview: route %v task %q mode %s", app.Route, app.TaskID, app.Local.BoardMode())
	}
	key(ui.Ctrl, ui.KeyTab)
	if app.TaskID != "t2" {
		t.Fatalf("⌃Tab: %s", app.TaskID)
	}
	key(ui.Cmd, ui.Key2)
	if app.deskNow() == nil || app.TaskID != "t2" {
		t.Fatalf("⌘2 at the last way of looking moved: %v %s", app.Route, app.TaskID)
	}
	key(ui.Cmd, ui.Key1)
	if app.Route != RouteOnHand || app.Local.BoardMode() != "overview" {
		t.Fatalf("⌘1: route %v mode %s", app.Route, app.Local.BoardMode())
	}
	key(ui.Cmd, ui.Key2)
	if app.TaskID != "t2" {
		t.Fatalf("Focus did not come back on the tab last in front: %s", app.TaskID)
	}
	app.focusTab("t4")
	app.openDesk("task:f1")
	app.openDesk("group:talk")
	if app.TaskID != "t4" {
		t.Fatalf("the desk opened on %s, want t4", app.TaskID)
	}
	key(0, ui.KeyEscape)
	if app.Route != RouteConversation {
		t.Fatalf("Esc from Focus: %v", app.Route)
	}
	key(ui.Cmd, ui.Key2)
	if app.deskNow() == nil {
		t.Fatal("⌘2 from the conversation did not open the way last looked at")
	}
}

// Back leaves the desk; it never walks the tabs.
func TestFocusTabsAreNoPlaces(t *testing.T) {
	app, _ := focusApp(t, i18n.ZH)
	app.Route = RouteConversation
	tt := focusTester(app, 1600)
	app.setLook(lookFocus)
	sbSettle(tt)
	app.focusTab("t2")
	app.focusTab("t3")
	sbSettle(tt)
	app.Back()
	if app.Route != RouteConversation {
		t.Fatalf("back went to %v %s", app.Route, app.TaskID)
	}
}

func TestFocusTakeOutJoinAndPair(t *testing.T) {
	app, sent := focusApp(t, i18n.ZH)
	app.setLook(lookFocus)
	tt := focusTester(app, 1600)
	d := app.deskNow()
	app.tabOut(nil, d, "t1")
	sbSettle(tt)
	if app.TaskID != "t4" || app.deskNow().has("t1") {
		t.Fatalf("taken out: in front %s, desk %v", app.TaskID, app.deskNow().cols)
	}
	// From anywhere else, a task put beside joins the group: three columns stand, so as a tab.
	app.OpenBeside("f1")
	if f := lastSidebar(sent, "layout"); f == nil || f.GroupID != "talk" || !reflect.DeepEqual(f.Cols, [][]string{{"t4"}, {"t2"}, {"t3", "f1"}}) {
		t.Fatalf("joined: %+v", f)
	}
	if app.TaskID != "f1" || app.deskNow() == nil || app.deskNow().group == nil {
		t.Fatalf("the task put beside is not in front: %s", app.TaskID)
	}
	// Beside a task pinned alone, the two become a group in its place.
	app, sent = focusApp(t, i18n.ZH)
	app.openDesk("task:f1")
	tt = focusTester(app, 1600)
	app.focusJoin("p1", "task:f1", "f1")
	app.OpenTask("p1")
	sbSettle(tt)
	if d := app.deskNow(); d == nil || !reflect.DeepEqual(d.cols, [][]string{{"f1"}, {"p1"}}) {
		t.Fatalf("the two do not stand side by side at once: %+v", d)
	}
	for _, o := range slices.Clone(app.ahead) {
		app.aheadAnswered(o.id, true) // the home said yes
	}
	oh := *app.S.OnHand
	oh.Sidebar, oh.Groups = app.homeSidebar, append(app.homeGroups, protocol.TaskGroup{ID: "new", Name: "专注视图", By: "you", Persona: "default", Members: []protocol.GroupMember{{TaskID: "f1"}, {TaskID: "p1"}}})
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	sbSettle(tt)
	if f := lastSidebar(sent, "pin"); f == nil || f.Ref.ID != "new" || f.Before == nil || f.Before.ID != "f1" {
		t.Fatalf("the group did not take the pin's place: %+v", f)
	}
	if f := lastSidebar(sent, "layout"); f == nil || !reflect.DeepEqual(f.Cols, [][]string{{"f1"}, {"p1"}}) {
		t.Fatalf("the pair's columns: %+v", f)
	}
}

// A tab carried with the pointer to the next column, and to the edge for a new one.
func TestFocusDragTab(t *testing.T) {
	app, sent := focusApp(t, i18n.ZH)
	app.setLook(lookFocus)
	tt := focusTester(app, 1600)
	at := func(id string) ui.Rect {
		for _, s := range app.fc.tabs {
			if s.id == id {
				return s.r
			}
		}
		t.Fatalf("no tab %s", id)
		return ui.Rect{}
	}
	from, to := at("t4"), at("t2")
	tt.Press(from.X+from.W/2, from.Y+from.H/2)
	tt.Frame()
	for i := 1; i <= 8; i++ {
		tt.Move(from.X+from.W/2+(to.X+to.W-from.X-from.W/2-10)*float32(i)/8, from.Y+from.H/2)
		tt.Frame()
	}
	tt.Release(to.X+to.W-10, from.Y+from.H/2)
	sbSettle(tt)
	if f := lastSidebar(sent, "layout"); f == nil || !reflect.DeepEqual(f.Cols, [][]string{{"t1"}, {"t2", "t4"}, {"t3"}}) {
		t.Fatalf("dragged beside t2: %+v", f)
	}
	if app.TaskID != "t4" {
		t.Errorf("the tab carried is not in front: %s", app.TaskID)
	}
}

func TestFocusSidebarRows(t *testing.T) {
	app, _ := focusApp(t, i18n.ZH)
	app.setLook(lookFocus)
	parts := app.focusParts(app.sidebarParts(app.S.Board()), app.deskNow())
	var got []string
	for _, r := range parts[0].rows {
		k := sbKey(r.ref)
		if r.sub {
			k = "  " + k
		}
		got = append(got, k)
	}
	want := []string{"group:talk", "  task:t1", "  task:t4", "  task:t2", "  task:t3", "group:post", "task:f1"}
	if len(parts) != 1 || !reflect.DeepEqual(got, want) {
		t.Fatalf("rows %v, want %v", got, want)
	}
}

// DUCTER_FOCUS_SHOTS=<dir> go test ./internal/views -run FocusShots
func TestFocusShots(t *testing.T) {
	dir := os.Getenv("DUCTER_FOCUS_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_FOCUS_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	write := func(tt *ui.Tester, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		_ = png.Encode(f, tt.Image())
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1150, 1400, 1600} {
			for _, dark := range []bool{false, true} {
				app, _ := focusApp(t, lang)
				app.setLook(lookFocus)
				tt := focusTester(app, w)
				tt.SetDark(dark)
				sbSettle(tt)
				write(tt, fmt.Sprintf("mac-%d-%s-%s", w, lang, map[bool]string{false: "light", true: "dark"}[dark]))
			}
		}
		app, _ := focusApp(t, lang)
		app.Route = RouteOnHand
		tt := focusTester(app, 1400)
		write(tt, "mac-first-"+string(lang))
		app.openDesk("task:f1")
		sbSettle(tt)
		write(tt, "mac-solo-"+string(lang))
		app.openDesk("group:post")
		app.focusTab("x1")
		sbSettle(tt)
		write(tt, "mac-dropped-"+string(lang))
	}
}
