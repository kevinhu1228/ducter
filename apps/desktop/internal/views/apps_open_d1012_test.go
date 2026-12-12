package views

import (
	"strings"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// D1012: ducter.open({ taskId }) opens that task when it exists; ({ newTask })
// opens New task with the text in it; nothing starts; paced; never over an open New task.
func TestAppOpenTaskAndNewTaskD1012(t *testing.T) {
	app, _ := appsApp(t, i18n.EN)
	b := app.Bridge()
	app.S.Tasks["ytrpkahn"] = &store.Task{ID: "ytrpkahn"}

	b.Post("a1b2c3", []byte(`{"t":"show","taskId":"../bad"}`))
	b.Post("a1b2c3", []byte(`{"t":"show","taskId":"nosuchtask"}`))
	if app.TaskID == "ytrpkahn" || app.nt.open {
		t.Fatalf("a bad or missing id opened something: task %q, new task %v", app.TaskID, app.nt.open)
	}
	b.shown = nil
	b.Post("a1b2c3", []byte(`{"t":"show","taskId":"ytrpkahn"}`))
	if app.Route != RouteTask || app.TaskID != "ytrpkahn" {
		t.Fatalf("task not opened: route %v id %q", app.Route, app.TaskID)
	}

	b.shown = nil
	b.Post("a1b2c3", []byte("{\"t\":\"show\",\"newTask\":{\"text\":\"  Review the\\u0007 Q3 claims\\r\\nby Friday  \"}}"))
	if !app.nt.open || app.nt.words != "Review the Q3 claims\nby Friday" {
		t.Fatalf("new task %v %q", app.nt.open, app.nt.words)
	}
	// While that New task is up, another open does nothing.
	b.shown = nil
	b.Post("a1b2c3", []byte(`{"t":"show","newTask":{"text":"something else"}}`))
	if app.nt.words != "Review the Q3 claims\nby Friday" {
		t.Fatalf("a second open changed the open sheet: %q", app.nt.words)
	}
	long := appNewTaskText(strings.Repeat("x", appNewTaskMax+20))
	if len([]rune(long)) != appNewTaskMax {
		t.Fatalf("cap %d", len([]rune(long)))
	}
}

func TestAppOpenPacedD1012(t *testing.T) {
	b := &AppBridge{}
	at := time.Unix(1000, 0)
	want := []struct {
		d  time.Duration
		ok bool
	}{{0, true}, {500 * time.Millisecond, false}, {1500 * time.Millisecond, true}, {3 * time.Second, true}, {4500 * time.Millisecond, true}, {6 * time.Second, true}, {8 * time.Second, false}, {61 * time.Second, true}}
	for _, w := range want {
		if got := b.paced("a", at.Add(w.d)); got != w.ok {
			t.Errorf("at %v: %v, want %v", w.d, got, w.ok)
		}
	}
	if !b.paced("other", at) {
		t.Error("another app has its own pace")
	}
}
