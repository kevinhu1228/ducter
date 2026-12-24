package views

import (
	"encoding/json"
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// goingApp is the author's week with one task they are still in, whose last round finished three
// days ago, and one under a PR that waits.
func goingApp(t *testing.T, lang i18n.Lang) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, tt, sent := listApp(t, lang, false)
	now := app.Now()
	cards := append([]protocol.TaskCard(nil), app.S.OnHand.Tasks...)
	title := "Redo Mem Wrapped 2026"
	if lang == i18n.ZH {
		title = "重做 Mem Wrapped 2026"
	}
	cards = append(cards, protocol.TaskCard{TaskID: "g1", Title: title, Project: "mem", Harness: "claude-code", Attention: protocol.Done, Going: true,
		OpenedAt: now.Add(-9 * 24 * time.Hour).UTC().Format(time.RFC3339), UpdatedAt: now.Add(-72 * time.Hour).UTC().Format(time.RFC3339),
		Place:      protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/weyl/dev/mem", Branch: "ducter/wrapped", BaseBranch: "main"},
		LastReport: &protocol.Report{TaskID: "g1", State: "done", Summary: map[bool]string{true: "第三屏换成了年度词云，动画重新对过节奏。", false: "The third screen is the year's word cloud now, and the motion is timed again."}[lang == i18n.ZH]}})
	oh := *app.S.OnHand
	oh.Tasks = cards
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	tt.Frame()
	tt.Frame()
	return app, tt, sent
}

func goingSettle(tt *ui.Tester) {
	for range 3 {
		tt.Frame()
	}
}

func TestGoingStandsWithTheOpenWork(t *testing.T) {
	app, tt, _ := goingApp(t, i18n.ZH)
	b := app.S.Board()
	has := func(ts []*store.Task) bool {
		return slices.ContainsFunc(ts, func(x *store.Task) bool { return x.ID == "g1" })
	}
	sp := app.splitOf(b)
	if !has(sp.going) || has(sp.today) || has(sp.earlier) || len(sp.going) != 1 {
		t.Fatalf("overview: going %d today %v earlier %v", len(sp.going), has(sp.today), has(sp.earlier))
	}
	app.oh.wayOn = true // D1122: past eight, 进行中 folds
	goingSettle(tt)
	all := tt.Texts()
	at := func(s string) int { return slices.Index(all, s) }
	// D1122: with the rest of what is on its way, last there, after what works and what waits.
	if way := app.wayOrder(app.onTheWayIn(b)); at("进行中") < 0 || at("在做") >= 0 || at("在等") >= 0 || way[len(way)-1].ID != "g1" {
		t.Errorf("进行中 %d, 在做 %d, 在等 %d", at("进行中"), at("在做"), at("在等"))
	}
	if at("这轮做完了") < 0 {
		t.Error("the card does not say 这轮做完了")
	}
	// The sidebar: an open row, never among the finished, whatever its age.
	seen := false
	for _, p := range app.sidebarParts(b) {
		for _, r := range p.rows {
			if r.task != nil && r.task.ID == "g1" {
				seen = true
				if r.done {
					t.Error("the sidebar counts it finished")
				}
			}
		}
	}
	if !seen {
		t.Error("the sidebar dropped it by age")
	}
	// The list: after what works, before what waits.
	rows := app.tableRows(tableTasks(b), protocol.TaskFilter{}, "", "", "")
	n := -1
	for i, x := range rows {
		if x.ID == "g1" {
			n = i
		}
	}
	for i, x := range rows {
		s := truthState(x)
		if (s == "working" && i > n) || (s == "waiting" && i < n) {
			t.Errorf("the list: %s (%s) at %d, going at %d", x.ID, s, i, n)
		}
	}
	if got := app.tableRows(tableTasks(b), protocol.TaskFilter{State: "going"}, "", "", ""); len(got) != 1 {
		t.Errorf("the filter 这轮做完了 shows %d", len(got))
	}
	app.oh.tbl.filter.State = "going"
	if got := app.filterFacts(nil, true); !slices.Equal(got, []string{"这轮做完了"}) {
		t.Errorf("the filter's words: %q", got)
	}
	app.oh.tbl.filter.State = ""
	// Told it is finished, it ages out at once.
	app.setGoing(app.S.Task("g1"), false)
	if sp := app.splitOf(app.S.Board()); len(sp.going) != 0 || !has(sp.earlier) {
		t.Error("marked finished, it still stands with the open work")
	}
}

// A question, a failure and a PR keep their own places.
func TestGoingYieldsToWhatNeedsYou(t *testing.T) {
	app, _, _ := goingApp(t, i18n.EN)
	set := func(att protocol.Attention, prs []protocol.TaskPR) boardSplit {
		oh := *app.S.OnHand
		oh.Tasks = slices.Clone(oh.Tasks)
		for i := range oh.Tasks {
			if oh.Tasks[i].TaskID == "g1" {
				oh.Tasks[i].Attention, oh.Tasks[i].PRs = att, prs
			}
		}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
		return app.splitOf(app.S.Board())
	}
	if sp := set(protocol.NeedsYou, nil); len(sp.going) != 0 {
		t.Error("a question stands under Still going")
	}
	if sp := set(protocol.Failed, nil); len(sp.going) != 0 {
		t.Error("a failure stands under Still going")
	}
	pr := protocol.TaskPR{PR: "nowledge-co/mem#1", URL: "https://github.com/nowledge-co/mem/pull/1", State: "open"}
	if sp := set(protocol.Done, []protocol.TaskPR{pr}); len(sp.going) != 0 || len(sp.ready)+len(sp.waiting) == 0 {
		t.Error("an open PR does not keep its place")
	}
	if sp := set(protocol.Done, nil); len(sp.going) != 1 {
		t.Error("the finished round does not")
	}
}

func lastMark(sent *[]any) *protocol.PastMarkReq {
	for i := len(*sent) - 1; i >= 0; i-- {
		if m, ok := (*sent)[i].(protocol.PastMarkReq); ok {
			return &m
		}
	}
	return nil
}

func TestGoingMenus(t *testing.T) {
	app, tt, sent := goingApp(t, i18n.EN)
	b, _ := json.Marshal(protocol.PastMarkPatch{Going: new(bool)})
	if string(b) != `{"going":false}` {
		t.Fatalf("the patch: %s", b)
	}
	// The opened task's ⋯.
	app.OpenTask("g1")
	goingSettle(tt)
	open := func() {
		t.Helper()
		if err := tt.Click(app.L.T("task.more")); err != nil {
			t.Fatal(err)
		}
		goingSettle(tt)
	}
	open()
	if err := tt.Click("Mark as finished"); err != nil {
		t.Fatalf("%v: %q", err, tt.Texts())
	}
	goingSettle(tt)
	if m := lastMark(sent); m == nil || m.TaskID != "g1" || m.Patch.Going == nil || *m.Patch.Going {
		t.Fatalf("Mark as finished sent %+v", m)
	}
	if stillGoing(app.S.Task("g1")) {
		t.Fatal("not at once on screen")
	}
	open()
	if err := tt.Click("Keep it going"); err != nil {
		t.Fatal(err)
	}
	goingSettle(tt)
	if m := lastMark(sent); !*m.Patch.Going || !stillGoing(app.S.Task("g1")) {
		t.Fatal("Keep it going did not")
	}
	open()
	if err := tt.Click("Pin"); err != nil {
		t.Fatal(err)
	}
	goingSettle(tt)
	if f := lastSidebar(sent, "pin"); f == nil || f.Ref.ID != "g1" || !app.sidebarView().Pinned("task", "g1") {
		t.Fatalf("Pin: %+v", f)
	}

	// A right click on its row, on the overview and in the list, says the same.
	for _, list := range []bool{false, true} {
		app, tt, _ := goingApp(t, i18n.EN)
		app.Local.SetBoardList(list)
		app.oh.wayOn = true // D1122: past eight, 进行中 folds
		goingSettle(tt)
		for _, id := range []string{"g1", app.splitOf(app.S.Board()).working[0].ID} {
			role, name := ui.RoleLink, app.S.Task(id).Title()
			if list {
				role, name = ui.RoleButton, app.tableLabel(app.S.Task(id))
			}
			tt.SetSize(1400, 2600)
			goingSettle(tt)
			n, ok := tt.AccessByRole(role, name)
			if !ok {
				t.Fatalf("list %v: no row %s", list, id)
			}
			tt.RightClickAt(n.Bounds.X+n.Bounds.W/2, n.Bounds.Y+n.Bounds.H/2)
			goingSettle(tt)
			all := tt.Texts()
			want := "Keep it going"
			if id == "g1" {
				want = "Mark as finished"
			}
			if !slices.Contains(all, "Pin") || !slices.Contains(all, want) {
				t.Errorf("list %v %s: the menu lacks Pin or %s", list, id, want)
			}
			tt.Key(0, ui.KeyEscape)
			goingSettle(tt)
			app.Route = RouteOnHand
			goingSettle(tt)
		}
	}
}

func TestFocusOfferedBeforeAPin(t *testing.T) {
	few, _, _ := listApp(t, i18n.EN, true)
	if few.focusOffered() {
		t.Fatal("four tasks and no pin offer Focus")
	}
	app, tt, sent := goingApp(t, i18n.EN)
	if !app.focusOffered() || app.deskHome() != nil {
		t.Fatal("eight tasks and no pin do not offer Focus")
	}
	if err := tt.Click("Focus"); err != nil {
		t.Fatal(err)
	}
	goingSettle(tt)
	all := strings.Join(tt.Texts(), "|")
	for _, want := range []string{"Keep the tasks you return to here", "Pin one and it stays, laid out the way you leave it."} {
		if !strings.Contains(all, want) {
			t.Errorf("the empty Focus lacks %q", want)
		}
	}
	// Pin stands on its title's line, centred on it.
	title, ok1 := tt.AccessByRole(ui.RoleLink, spoken(app.L, "Round done", "Redo Mem Wrapped 2026"))
	pin, ok2 := tt.AccessByRole(ui.RoleButton, spoken(app.L, "Pin", "Redo Mem Wrapped 2026"))
	if d := title.Bounds.Y + title.Bounds.H/2 - pin.Bounds.Y - pin.Bounds.H/2; !ok1 || !ok2 || d > 0.5 || d < -0.5 {
		t.Errorf("Pin is off its row's middle: %v %v %v", ok1, ok2, d)
	}
	near := app.focusTasks()
	if len(near) != focusNear || near[0].ID != "g1" || truthState(near[1]) != "working" {
		t.Fatalf("offered to pin: %d, first %s", len(near), near[0].ID)
	}
	// ⌘1 comes back to the list, ⌘2 returns.
	tt.Key(ui.Cmd, ui.Key1)
	goingSettle(tt)
	if app.Local.BoardMode() != lookList {
		t.Fatalf("⌘1 from the empty Focus: %s", app.Local.BoardMode())
	}
	tt.Key(ui.Cmd, ui.Key2)
	goingSettle(tt)
	if !app.focusEmptyOn() {
		t.Fatal("⌘2 did not come back to Focus")
	}
	if err := tt.Click("Pin"); err != nil {
		t.Fatal(err)
	}
	goingSettle(tt)
	if f := lastSidebar(sent, "pin"); f == nil || f.Ref.ID != "g1" {
		t.Fatalf("Pin sent %+v", f)
	}
	if app.deskNow() == nil || app.TaskID != "g1" {
		t.Fatalf("the first pin did not open in Focus: %v %s", app.Route, app.TaskID)
	}
}

func TestFindLooksPastTheLens(t *testing.T) {
	for _, list := range []bool{false, true} {
		app, tt, sent := goingApp(t, i18n.EN)
		app.Local.SetBoardList(list)
		app.Local.SetLens("hawdb")
		app.oh.tbl.filter = protocol.TaskFilter{State: "working"}
		app.oh.source = srcLensPrefix + "github"
		app.oh.filter = 1
		app.oh.find = "wrapped"
		goingSettle(tt)
		if !slices.Equal(app.oh.order, []string{"g1"}) {
			t.Fatalf("list %v: Find across a lens shows %v", list, app.oh.order)
		}
		tt.Advance(2 * pastDebounce)
		goingSettle(tt)
		q, ok := lastPast[protocol.PastReq](*sent)
		if !ok || q.Query.Q != "wrapped" || !strings.HasPrefix(q.ID, store.FindID) {
			t.Fatalf("list %v: Find did not ask about past tasks: %+v", list, q)
		}
		app.Receive(protocol.ServerFrame{T: "past_result", Past: &protocol.PastFrame{ID: "find0", Items: []protocol.PastItem{{TaskID: "old", Title: "An older question"}}}})
		if len(app.foundPast("wrapped")) != 0 {
			t.Fatal("an older question's answer is shown")
		}
		app.Receive(protocol.ServerFrame{T: "past_result", Past: &protocol.PastFrame{ID: q.ID, Items: []protocol.PastItem{
			{TaskID: "g1", Title: "Redo Mem Wrapped 2026", Attention: protocol.Done},
			{TaskID: "p9", Title: "Mem Wrapped 2025", Attention: protocol.Done, UpdatedAt: app.Now().Add(-300 * 24 * time.Hour).UTC().Format(time.RFC3339)}}}})
		goingSettle(tt)
		if app.S.Past.Result != nil {
			t.Error("the board's Find took the Past tasks place's own answer")
		}
		if got := app.foundPast("wrapped"); len(got) != 1 || got[0].TaskID != "p9" {
			t.Fatalf("past tasks: %+v", got)
		}
		all := tt.Texts()
		if !slices.Contains(all, "Past tasks") || !slices.Contains(all, "Look for “wrapped” in Past tasks") {
			t.Errorf("list %v: %q", list, all)
		}
		if err := tt.Click("Mem Wrapped 2025"); err != nil {
			t.Fatal(err)
		}
		goingSettle(tt)
		if app.Route != RouteTask || app.TaskID != "p9" {
			t.Errorf("list %v: the past task did not open: %v %s", list, app.Route, app.TaskID)
		}
		// Find let go, the narrowing is back.
		app.Route, app.oh.find = RouteOnHand, ""
		goingSettle(tt)
		if app.Local.Lens() != "hawdb" || slices.Contains(app.oh.order, "g1") {
			t.Errorf("list %v: the lens is not back: %v", list, app.oh.order)
		}
	}
}

// The keys' outline follows the sheet's own corners at its ends (it was cut off there).
func TestListOutlineCorners(t *testing.T) {
	app, tt, _ := goingApp(t, i18n.EN)
	app.Local.SetBoardList(true)
	app.oh.find = "wrapped"
	app.oh.focus = "g1"
	tt.SetScale(2)
	goingSettle(tt)
	n, ok := tt.AccessByRole(ui.RoleButton, app.tableLabel(app.S.Task("g1")))
	if !ok {
		t.Fatal("no row")
	}
	img := tt.Image()
	want := app.T.Accent
	// On the corner's diagonal, inside the 2 pt ring: r − (r−1)/√2 from each edge.
	r := app.T.RadiusMD - 1
	d := r - (r-1)*0.70711
	for _, p := range [][2]float32{{n.Bounds.X + d, n.Bounds.Y + d}, {n.Bounds.X + n.Bounds.W - d, n.Bounds.Y + d}, {n.Bounds.X + d, n.Bounds.Y + n.Bounds.H - d}, {n.Bounds.X + n.Bounds.W - d, n.Bounds.Y + n.Bounds.H - d}} {
		r, g, b, _ := img.At(int(p[0]*2), int(p[1]*2)).RGBA()
		near := func(x uint32, y uint8) bool { return int(x>>8)-int(y) < 40 && int(y)-int(x>>8) < 40 }
		if !near(r, want.R) || !near(g, want.G) || !near(b, want.B) {
			t.Errorf("the outline is broken at %v: %d %d %d", p, r>>8, g>>8, b>>8)
		}
	}
}

// A card with aside comes for its pinned row and its desk alone: never on the board or in a count.
func TestPinnedLongFinishedStaysOffTheBoard(t *testing.T) {
	app, tt, _ := goingApp(t, i18n.EN)
	before := app.S.Board().Counts
	old := app.Now().Add(-9 * 24 * time.Hour).UTC().Format(time.RFC3339)
	oh := *app.S.OnHand
	oh.Tasks = append(slices.Clone(oh.Tasks),
		protocol.TaskCard{TaskID: "o1", Title: "Pinned long ago", Attention: protocol.Done, Aside: true, OpenedAt: old, UpdatedAt: old},
		protocol.TaskCard{TaskID: "o2", Title: "In a pinned group", Attention: protocol.Done, Aside: true, OpenedAt: old, UpdatedAt: old})
	oh.Groups = []protocol.TaskGroup{{ID: "gr", Name: "The talk", By: "you", Persona: "default", Members: []protocol.GroupMember{{TaskID: "o2"}}}}
	oh.Sidebar = &protocol.SidebarView{Pins: []protocol.SidebarRef{{Kind: "task", ID: "o1"}, {Kind: "group", ID: "gr"}, {Kind: "task", ID: "g1"}}}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	goingSettle(tt)
	b := app.S.Board()
	if b.Counts != before {
		t.Errorf("the counts moved: %+v, were %+v", b.Counts, before)
	}
	on := map[string]bool{}
	for _, l := range b.Lanes {
		for _, x := range l {
			on[x.ID] = true
		}
	}
	if on["o1"] || on["o2"] || !on["g1"] {
		t.Fatalf("on the board: o1 %v, o2 %v, going %v", on["o1"], on["o2"], on["g1"])
	}
	for _, x := range app.tableRows(tableTasks(b), protocol.TaskFilter{}, "", "", "") {
		if x.ID == "o1" || x.ID == "o2" {
			t.Errorf("the list shows %s", x.ID)
		}
	}
	parts := app.sidebarParts(b)
	var pinned []string
	for _, r := range parts[0].rows {
		title, _, _, _ := app.sbRowWords(r)
		pinned = append(pinned, title)
		if r.task != nil && r.task.ID == "o1" && !r.done {
			t.Error("the pinned finished task lost its state")
		}
	}
	if parts[0].key != "pinned" || len(pinned) != 3 || pinned[0] != "Pinned long ago" || pinned[1] != "The talk" {
		t.Fatalf("Pinned: %q", pinned)
	}
	app.setLook(lookFocus)
	app.openDesk("group:gr")
	goingSettle(tt)
	if app.TaskID != "o2" || !strings.Contains(strings.Join(tt.Texts(), "|"), "In a pinned group") {
		t.Errorf("its desk: %s", app.TaskID)
	}
	// The opened task says its round is done, never the whole.
	app.openDesk("task:g1")
	goingSettle(tt)
	if !slices.Contains(tt.Texts(), "Round done") {
		t.Errorf("the opened task does not say Round done: %q", tt.Texts())
	}
}

// D1106: Focus was out of sight for whoever works inside a task. The choice stands in the sidebar,
// in one place beside the board and an opened task.
func TestLooksStandBesideATask(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		app, tt, _ := goingApp(t, lang)
		focus := app.L.T("onhand.focus")
		tt.SetSize(1400, 900)
		sbSettle(tt)
		on, ok := tt.AccessByRole(ui.RoleRadio, focus)
		if !ok {
			t.Fatal("the board lacks Focus")
		}
		if on.Bounds.X > sbMaxW {
			t.Fatalf("the choice stands on the board, not in the sidebar: %v", on.Bounds)
		}
		app.oh.sb.hidden = true
		sbSettle(tt)
		if b, ok := tt.AccessByRole(ui.RoleRadio, focus); !ok || b.Bounds.X < sbMinW {
			t.Fatalf("with the sidebar folded the board lost the choice: %v", b.Bounds)
		}
		app.oh.sb.hidden = false
		sbSettle(tt)
		app.OpenTask("g1")
		sbSettle(tt)
		at, ok := tt.AccessByRole(ui.RoleRadio, focus)
		if !ok || app.Route != RouteTask {
			t.Fatal("an opened task lacks Focus")
		}
		if d := at.Bounds.Y - on.Bounds.Y; d > 1 || d < -1 || at.Bounds.X-on.Bounds.X > 1 {
			t.Errorf("Focus moved from %v to %v when a task opened", on.Bounds, at.Bounds)
		}
		app.Local.SetSidebarWidth(sbMinW)
		sbSettle(tt)
		for _, k := range []string{"onhand.overview", "onhand.list", "onhand.focus"} {
			b, ok := tt.AccessByRole(ui.RoleRadio, app.L.T(k))
			if !ok || b.Bounds.X+b.Bounds.W > sbMinW-8 {
				t.Errorf("%s leaves the narrowest sidebar: %v", k, b.Bounds)
			}
		}
		if dir := os.Getenv("DUCTER_FOCUS_SHOTS"); dir != "" {
			looksShot(t, tt, filepath.Join(dir, "looks-min-"+string(lang)+".png"))
			app.Local.SetSidebarWidth(0)
			for _, dark := range []bool{false, true} {
				tt.SetDark(dark)
				sbSettle(tt)
				looksShot(t, tt, filepath.Join(dir, fmt.Sprintf("looks-task-%s-%v.png", lang, dark)))
			}
			tt.SetDark(false)
		}
		if err := tt.Click(focus); err != nil {
			t.Fatal(err)
		}
		sbSettle(tt)
		if !app.focusEmptyOn() {
			t.Fatalf("Focus from a task: route %v mode %s", app.Route, app.Local.BoardMode())
		}
	}
}

func looksShot(t *testing.T, tt *ui.Tester, file string) {
	t.Helper()
	f, err := os.Create(file)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	_ = png.Encode(f, tt.Image())
}
