package views

// D1109: a pinned mini app is a row in the Tasks sidebar, on the board and beside an opened task.

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestPinnedAppsInTheSidebar(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		app, tt, _ := goingApp(t, lang)
		names := map[i18n.Lang][2]string{i18n.ZH: {"任务看板", "等你 2，在做 3"}, i18n.EN: {"Task board", "2 need you, 3 working"}}[lang]
		long := map[i18n.Lang][2]string{i18n.ZH: {"北京出差 11/20–21 花销", "2 笔，合计 ¥1,698"}, i18n.EN: {"Beijing trip 11/20–21 expenses", "2 costs, ¥1,698 in all"}}[lang]
		app.S.Apps = []protocol.AppMeta{
			{ID: "b1", Name: names[0], Summary: names[1], Icon: "check", Pinned: true, Updated: "2026-12-23T06:00:00Z"},
			{ID: "e1", Name: long[0], Summary: long[1], Icon: "suitcase", Pinned: true, Updated: "2026-12-22T06:00:00Z"},
			{ID: "x1", Name: "Not pinned", Updated: "2026-12-23T07:00:00Z"},
		}
		opened := ""
		app.OpenAppWindow = func(id, _ string) { opened = id }
		tt.SetSize(1400, 900)
		sbSettle(tt)
		if hasText(tt, "Not pinned") {
			t.Error("an app that isn't pinned stands in the sidebar")
		}
		label := spoken(app.L, app.L.T("board.open", names[0]), names[1])
		on, ok := tt.AccessByRole(ui.RoleButton, label)
		if !ok || on.Bounds.X > sbMaxW {
			t.Fatalf("no row for the pinned app: %v", on.Bounds)
		}
		app.OpenTask("g1")
		sbSettle(tt)
		at, ok := tt.AccessByRole(ui.RoleButton, label)
		if !ok || at.Bounds.Y-on.Bounds.Y > 1 {
			t.Fatalf("beside a task the row went from %v to %v", on.Bounds, at.Bounds)
		}
		click(t, tt, names[0])
		if opened != "b1" {
			t.Errorf("a click opened %q", opened)
		}
		if dir := os.Getenv("DUCTER_FOCUS_SHOTS"); dir != "" {
			for _, dark := range []bool{false, true} {
				tt.SetDark(dark)
				sbSettle(tt)
				looksShot(t, tt, filepath.Join(dir, fmt.Sprintf("sidebar-apps-%s-%v.png", lang, dark)))
			}
		}
	}
}
