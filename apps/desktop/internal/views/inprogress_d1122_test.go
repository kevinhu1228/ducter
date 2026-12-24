package views

// D1122 (D1028): 进行中 / In progress is first, everywhere, and says where each task stands. The
// rows, their order, words and marks are one shared fixture both clients read (the web's
// in-progress-d1122.test.tsx).

import (
	"encoding/json"
	"os"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

type wayFixture struct {
	OnHand protocol.OnHand `json:"onHand"`
	Want   struct {
		Parts []string `json:"parts"`
		Rows  []struct {
			ID, Carrier, Project, Mark, Tone, En, Zh string
		} `json:"rows"`
		Elsewhere map[string]string `json:"elsewhere"`
		Never     []string          `json:"never"`
		Count     int               `json:"count"`
		Head      map[string]string `json:"head"`
	} `json:"want"`
}

// readWay is the shared fixture with its times stamped: "-N" is N minutes ago.
func readWay(t *testing.T) wayFixture {
	t.Helper()
	raw, err := os.ReadFile("../../../../packages/protocol/fixtures/in-progress.json")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	raw = regexp.MustCompile(`"-\d+"`).ReplaceAllFunc(raw, func(m []byte) []byte {
		n, _ := strconv.Atoi(strings.Trim(string(m), `"`))
		return []byte(`"` + now.Add(time.Duration(n)*time.Minute).UTC().Format(time.RFC3339Nano) + `"`)
	})
	var f wayFixture
	if err := json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

func wayApp(t *testing.T, lang i18n.Lang, w, h int) (*App, *ui.Tester, wayFixture) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status, app.LocaleFixed, app.S.Welcomed = client.Connected, true, true
	f := readWay(t)
	oh := f.OnHand
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	app.Route = RouteOnHand
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	sbSettle(tt)
	return app, tt, f
}

func wayPart(app *App) sbPart {
	for _, p := range app.sidebarParts(app.S.Board()) {
		if p.key == "inprogress" {
			return p
		}
	}
	return sbPart{}
}

func TestInProgressRows(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		app, _, f := wayApp(t, lang, 1400, 900)
		rows := wayPart(app).rows
		if len(rows) != len(f.Want.Rows) {
			t.Fatalf("%d rows, want %d", len(rows), len(f.Want.Rows))
		}
		for i, w := range f.Want.Rows {
			r := rows[i]
			_, carrier := app.carrierOf(r.task.ID)
			_, _, words, ink := app.sbRowWords(r)
			tone, want := "", w.En
			if ink == app.T.Failed.Ink {
				tone = "failed"
			}
			if lang == i18n.ZH {
				want = w.Zh
			}
			if r.task.ID != w.ID || carrier != w.Carrier || app.wayWhere(r) != w.Project || words != want || tone != w.Tone {
				t.Errorf("%s row %d: %s by %q in %q says %q (%s), want %+v", lang, i, r.task.ID, carrier, app.wayWhere(r), words, tone, w)
			}
		}
		b := app.S.Board()
		if got := app.headLine(b, "", app.stateCounts(b, "")); got != f.Want.Head[string(lang)] {
			t.Errorf("%s head %q, want %q", lang, got, f.Want.Head[string(lang)])
		}
		if n := app.wayCount(b, ""); n != f.Want.Count {
			t.Errorf("%d on the way, want %d", n, f.Want.Count)
		}
	}
}

// It is the first part; a task in it stands nowhere else but in 置顶; an Auto's rounds are no rows.
func TestInProgressStandsOnce(t *testing.T) {
	app, _, f := wayApp(t, i18n.EN, 1400, 900)
	where := map[string]string{}
	var keys []string
	for _, p := range app.sidebarParts(app.S.Board()) {
		keys = append(keys, p.key)
		for _, r := range p.rows {
			if r.task == nil {
				continue
			}
			if at := where[r.task.ID]; at != "" {
				t.Errorf("%s stands in %s and %s", r.task.ID, at, p.key)
			}
			where[r.task.ID] = p.key
		}
	}
	if !slices.Equal(keys, f.Want.Parts) {
		t.Errorf("parts %v, want %v", keys, f.Want.Parts)
	}
	for id, want := range f.Want.Elsewhere {
		if where[id] != want {
			t.Errorf("%s stands in %q, want %q", id, where[id], want)
		}
	}
	for _, id := range f.Want.Never {
		if where[id] != "" {
			t.Errorf("an Auto's round %s is a row", id)
		}
	}
}

// A step landing never moves a row; a task that finishes goes back to its project.
func TestInProgressHoldsStill(t *testing.T) {
	app, tt, f := wayApp(t, i18n.EN, 1400, 900)
	ids := func() (out []string) {
		for _, r := range wayPart(app).rows {
			out = append(out, r.task.ID)
		}
		return
	}
	before := ids()
	oh := f.OnHand
	oh.Tasks = append([]protocol.TaskCard(nil), oh.Tasks...)
	for i := range oh.Tasks {
		if id := oh.Tasks[i].TaskID; id == "checkout" || id == "search" {
			oh.Tasks[i].UpdatedAt = time.Now().UTC().Format(time.RFC3339Nano)
		}
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	sbSettle(tt)
	if got := ids(); !slices.Equal(got, before) {
		t.Errorf("a step moved a row: %v, was %v", got, before)
	}
	oh.Tasks = append([]protocol.TaskCard(nil), oh.Tasks...)
	oh.Tasks[0].Attention = protocol.Done
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	for _, p := range app.sidebarParts(app.S.Board()) {
		for _, r := range p.rows {
			if r.task != nil && r.task.ID == "checkout" && p.key != "project:github.com/acme/webshop" {
				t.Errorf("a finished task stands in %s", p.key)
			}
		}
	}
}

// Past eight, n more; one task alone has no head; no key or drag reorders the part.
func TestInProgressFoldsAndKeepsItsOrder(t *testing.T) {
	app, tt, _ := wayApp(t, i18n.EN, 1400, 900)
	if !hasText(tt, "3 more") || hasText(tt, "Update openssl to 3.5.2") {
		t.Errorf("eleven rows do not fold to eight: %q", tt.Texts())
	}
	if err := tt.Click("3 more"); err != nil {
		t.Fatal(err)
	}
	sbSettle(tt)
	if !hasText(tt, "Dependency updates") || !hasText(tt, "Update openssl to 3.5.2") {
		t.Error("n more does not open the rest")
	}
	one := []sbPart{{key: "inprogress", rows: make([]sbItem, 1)}}
	if sbHeads(one) || !sbHeads([]sbPart{{key: "inprogress", rows: make([]sbItem, 2)}}) {
		t.Error("heads")
	}
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	parts := app.sidebarParts(app.S.Board())
	app.sbStep(parts, parts[0].rows[0], 1)
	app.oh.sb.drag = sbDrag{item: parts[0].rows[0], on: true}
	app.sbDropAt(nil, sbSlot{item: parts[0].rows[3], part: "inprogress"})
	if len(sent) != 0 {
		t.Errorf("In progress was reordered: %+v", sent)
	}
}

// ⌘-click on a sidebar row stands it beside the opened task (it replaced the task), its menu says the
// same, ⌘\ takes the next that doesn't stand yet, and no task menu offers an unnamed next one.
func TestSidebarOpensBeside(t *testing.T) {
	app, tt, _ := wayApp(t, i18n.EN, 1400, 900)
	app.OpenTask("checkout")
	sbSettle(tt)
	name := app.S.Task("limits").Title()
	find := func() string {
		t.Helper()
		for _, n := range tt.AccessAll() {
			if n.Role == ui.RoleLink && strings.HasPrefix(n.Name, name) {
				return n.Name
			}
		}
		t.Fatalf("no row %q", name)
		return ""
	}
	if err := tt.ClickWith(ui.Cmd, find()); err != nil {
		t.Fatal(err)
	}
	sbSettle(tt)
	if !slices.Equal(app.beside, []string{"checkout", "limits"}) {
		t.Fatalf("⌘-click: beside %v", app.beside)
	}
	app.OpenNextBeside()
	if len(app.beside) != 3 || app.beside[2] != "hours" { // after limits: checkout stands already
		t.Errorf("⌘\\: beside %v", app.beside)
	}
	src, _ := os.ReadFile("task.go")
	if strings.Contains(string(src), "a.OpenBeside(next)") {
		t.Error("a task's own menu opens an unnamed next task beside")
	}
}
