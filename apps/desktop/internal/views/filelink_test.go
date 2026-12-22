package views

import (
	"context"
	"encoding/base64"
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

// D356: the live bug. A task on the home (hel) said 「已完成
// review-10419-restart-round59.md。」 with the name a link to its scratch
// path; on the Mac, the hover showed the path and a click did nothing (no
// OnLink: MyGo sent a path with no scheme to a router that has none). Now a
// click asks the home for the file and the viewer opens on the copy it
// keeps; when it can't, the sheet says why in one line.
const linkPath = "/root/.ducter/scratch/swj3zc4w/review-10419-restart-round59.md"

func linkApp(t *testing.T, lang i18n.Lang) (*App, *[]any, *fakeHome) {
	app, sent, h := mediaApp(t, lang)
	app.URL = "ws://hel.example:7777/ws" // the home is another computer
	zh := lang == i18n.ZH
	words := "Done: [review-10419-restart-round59.md](" + linkPath + ")."
	if zh {
		words = "已完成 [review-10419-restart-round59.md](" + linkPath + ")。"
	}
	ts := protocol.TaskStream("swj3zc4w")
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		mev(1, 9*time.Minute, ts, protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "swj3zc4w", Title: "Review PR 10419", Harness: "codex", Place: protocol.Place{Kind: "none"}, Brief: "review"}),
		mev(2, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: words}),
	}})
	return app, sent, h
}

func fileAsks(sent *[]any) []protocol.FileOpenReq {
	var out []protocol.FileOpenReq
	for _, f := range *sent {
		if r, ok := f.(protocol.FileOpenReq); ok {
			out = append(out, r)
		}
	}
	return out
}

func TestFileLinkPath(t *testing.T) {
	for in, want := range map[string]string{
		linkPath:                   linkPath,
		"file://" + linkPath:       linkPath,
		"file:///tmp/a%20b.md#L3":  "/tmp/a b.md",
		"~/notes/x.md":             "~/notes/x.md",
		"https://example.com/a.md": "",
		"mailto:a@b.c":             "",
		"#install":                 "",
		"review.md":                "",
		"//cdn.example.com/x.js":   "",
		"/":                        "",
	} {
		if got := protocol.FileLinkPath(in); got != want {
			t.Errorf("FileLinkPath(%q) = %q, want %q", in, got, want)
		}
	}
	if n := protocol.FileLinkName(linkPath); n != "review-10419-restart-round59.md" {
		t.Errorf("name: %q", n)
	}
}

func TestFileLink(t *testing.T) {
	app, sent, h := linkApp(t, i18n.ZH)
	tt := mediaTester(app, 1100, 860)
	click(t, tt, "review-10419-restart-round59.md")
	asks := fileAsks(sent)
	if len(asks) != 1 || asks[0].Path != linkPath || asks[0].T != "file_open" {
		t.Fatalf("the click asked the home for %+v", asks)
	}
	if fv := app.fileView; fv == nil || fv.link != linkPath {
		t.Fatalf("no sheet while it comes: %+v", app.fileView)
	}
	if got := texts(tt); !strings.Contains(got, "正在打开…") || !strings.Contains(got, linkPath) {
		t.Errorf("the sheet while it comes: %s", got)
	}
	// The home answers with its copy: the viewer reads it, laid out.
	ref := h.fileRef([]byte(reportMD(true)), "text/markdown", "review-10419-restart-round59.md")
	app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[0].ID, OK: true, File: &ref})
	tt.Frame()
	tt.Frame()
	if fv := app.fileView; fv == nil || fv.link != "" || fv.ref.ID != ref.ID {
		t.Fatalf("the viewer didn't open on the home's copy: %+v", app.fileView)
	}
	if got := texts(tt); !strings.Contains(got, "调查：点开文件为什么会打开 hel 上的链接") || !strings.Contains(got, "存一份") {
		t.Errorf("the file: %s", got)
	}
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	if app.fileView != nil {
		t.Errorf("Esc didn't close it")
	}

	// Refused: the one line why, Esc goes back.
	click(t, tt, "review-10419-restart-round59.md")
	asks = fileAsks(sent)
	app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[len(asks)-1].ID, WbError: "outside"})
	tt.Frame()
	if got := texts(tt); !strings.Contains(got, "这个文件不在任何一个任务自己的文件夹里，Ducter 不会打开它。") {
		t.Errorf("outside: %s", got)
	}
	// A late answer to an older ask never replaces it.
	app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[0].ID, OK: true, File: &ref})
	if app.fileView == nil || app.fileView.link == "" {
		t.Errorf("an old answer opened the file")
	}
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	if app.fileView != nil {
		t.Errorf("Esc didn't close the refusal")
	}
	// Unreachable: Retry asks again.
	click(t, tt, "review-10419-restart-round59.md")
	asks = fileAsks(sent)
	app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[len(asks)-1].ID, WbError: "offline"})
	tt.Frame()
	click(t, tt, "重试")
	if n := len(fileAsks(sent)); n != len(asks)+1 {
		t.Errorf("Retry: %d asks, want %d", n, len(asks)+1)
	}
}

// openedHere clicks a link and waits for the file to be read off the disk.
func openedHere(t *testing.T, app *App, tt *ui.Tester, path, task string) {
	t.Helper()
	app.OpenFileLink(path, task)
	tt.Frame()
	tt.Frame()
}

// D1094: a file on this Mac opens from this Mac, in the viewer, nothing asked
// of the home: with the Ducter here, any; with the home elsewhere, what a task
// that works here may show. Everything else asks the home.
func TestFileLinkHere(t *testing.T) {
	data := t.TempDir()
	t.Setenv("DUCTER_DATA_DIR", data)
	app, sent, h := mediaApp(t, i18n.EN)
	app.URL = ""
	tt := mediaTester(app, 1100, 860)
	f := filepath.Join(t.TempDir(), "notes.md")
	os.WriteFile(f, []byte("# here"), 0o600)
	openedHere(t, app, tt, f, "")
	if fv := app.fileView; len(fileAsks(sent)) != 0 || fv == nil || fv.link != "" || fv.text != "# here" || fv.ref.Type != "text/markdown" {
		t.Fatalf("a local file: asks %d, viewer %+v", len(fileAsks(sent)), fv)
	}

	// The home is another computer; a task worked here (its evidence is in this Mac's Ducter folder).
	app.URL = "ws://hel.example:7777/ws"
	dir := filepath.Join(data, "evidence", "i36gdb3a", "letter31")
	os.MkdirAll(dir, 0o700)
	page := filepath.Join(dir, "Mem-Product.md")
	os.WriteFile(page, []byte("# letter"), 0o600)
	openedHere(t, app, tt, page, "")
	if fv := app.fileView; len(fileAsks(sent)) != 0 || fv == nil || fv.text != "# letter" {
		t.Fatalf("a worker's file here: asks %+v, viewer %+v", fileAsks(sent), fv)
	}
	// A folder shows in Finder.
	openedHere(t, app, tt, dir, "i36gdb3a")
	if real, _ := filepath.EvalSymlinks(dir); len(h.revealed) != 1 || h.revealed[0] != real || len(fileAsks(sent)) != 0 {
		t.Errorf("a folder: revealed %q, asks %+v", h.revealed, fileAsks(sent))
	}

	// Asked of the home: Ducter's own data here, a file here that no task may show, a link out of
	// a task's folder, and a path that isn't here.
	os.WriteFile(filepath.Join(data, "worker.json"), []byte("{}"), 0o600)
	link := filepath.Join(dir, "out.md")
	os.Symlink(f, link)
	for i, p := range []string{filepath.Join(data, "worker.json"), f, link, "/srv/ducter/scratch/t1/out.md"} {
		app.fileView = nil
		openedHere(t, app, tt, p, "t1")
		if a := fileAsks(sent); len(a) != i+1 || a[i].Path != p || a[i].TaskID != "t1" {
			t.Errorf("%s: %+v", p, a)
		}
	}
}

// D1094: Save to Nowledge Mem of a file opened from here: the home reads it
// first (it never had the bytes), then keeps it.
func TestFileHereKeptInMem(t *testing.T) {
	data := t.TempDir()
	t.Setenv("DUCTER_DATA_DIR", data)
	app, sent, _ := mediaApp(t, i18n.EN)
	app.URL = "ws://hel.example:7777/ws"
	tt := mediaTester(app, 1100, 860)
	dir := filepath.Join(data, "scratch", "i36gdb3a")
	os.MkdirAll(dir, 0o700)
	p := filepath.Join(dir, "a.md")
	os.WriteFile(p, []byte("# a"), 0o600)
	openedHere(t, app, tt, p, "")
	ref := app.fileView.ref
	app.keepInMem(ref)
	saves := func() (n int) {
		for _, f := range *sent {
			if r, ok := f.(protocol.MemFileSaveReq); ok && r.Media == ref.ID {
				n++
			}
		}
		return
	}
	asks := fileAsks(sent)
	if len(asks) != 1 || asks[0].Path != p || saves() != 0 {
		t.Fatalf("asks %+v, saves %d", asks, saves())
	}
	app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[0].ID, OK: true, File: &ref})
	if saves() != 1 {
		t.Errorf("saves %d", saves())
	}
}

// D1094: a card's file, made by a task that worked here, is read from that
// task's folder, and only when it is the very same bytes.
func TestCardFileFoundHere(t *testing.T) {
	data := t.TempDir()
	t.Setenv("DUCTER_DATA_DIR", data)
	app, _, h := mediaApp(t, i18n.ZH)
	app.URL = "ws://hel.example:7777/ws"
	tt := mediaTester(app, 1100, 860)
	body := []byte("# 信\n")
	ref := h.fileRef(body, "text/markdown", "letter.md")
	ref.From = &protocol.MediaFrom{TaskID: "i36gdb3a"}
	dir := filepath.Join(data, "evidence", "i36gdb3a", "deep")
	os.MkdirAll(dir, 0o700)
	at := filepath.Join(dir, "letter.md")
	read := func() string {
		b, err := app.fetchRef(ref, nil)(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	os.WriteFile(at, []byte("# 别\n"), 0o600) // the same name and size, other words
	if read() != string(body) || h.gets[ref.ID] != 1 {
		t.Fatalf("another file of that name was taken for it (%d gets)", h.gets[ref.ID])
	}
	os.WriteFile(at, body, 0o600)
	if read() != string(body) || h.gets[ref.ID] != 1 {
		t.Errorf("not found here (%d gets)", h.gets[ref.ID])
	}

	// A big one says how much has come.
	ref.Bytes = 10449606
	app.fileView = &fileViewState{open: true, ref: ref, loading: true, got: 3 << 20}
	tt.Frame()
	if got := texts(tt); !strings.Contains(got, "正在打开… 3.0 MB / 10.0 MB") {
		t.Errorf("the wait: %s", got)
	}
	if out := os.Getenv("DUCTER_FILELINK_SHOTS"); out != "" {
		f, _ := os.Create(filepath.Join(out, "mac-zh-coming.png"))
		png.Encode(f, tt.Image())
		f.Close()
	}
}

// D1094: a picture's link opens that picture, never the conversation's first.
func TestPictureLinkOpensThatOne(t *testing.T) {
	app, sent, h := linkApp(t, i18n.EN)
	other, mine := h.ref(t, phoneShot(), ""), h.ref(t, generated(), "")
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		mev(3, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "x", Media: []protocol.MediaRef{other}}),
	}})
	tt := mediaTester(app, 1100, 860)
	openedHere(t, app, tt, "/root/.ducter/scratch/swj3zc4w/cat.png", "")
	a := fileAsks(sent)
	app.Receive(protocol.ServerFrame{T: "file_open", ID: a[0].ID, OK: true, File: &mine})
	if v := app.med().viewer; v == nil || !v.open || len(v.items) != 1 || v.items[0].ID != mine.ID {
		t.Errorf("viewer %+v", v)
	}
}

// Shots (D75: outside git):
//
//	DUCTER_FILELINK_SHOTS=../../../../.shots/file-link go test ./internal/views -run FileLinkShots
func TestFileLinkShots(t *testing.T) {
	dir := os.Getenv("DUCTER_FILELINK_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_FILELINK_SHOTS not set")
	}
	os.MkdirAll(dir, 0o755)
	t.Setenv("DUCTER_MEDIA_SHOTS", dir) // the tester at 2x
	shot := func(tt *ui.Tester, name string) {
		tt.Advance(time.Second)
		tt.Frame()
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		png.Encode(f, tt.Image())
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		l := string(lang)
		app, sent, h := linkApp(t, lang)
		tt := mediaTester(app, 1100, 860)
		shot(tt, "mac-"+l+"-0-link")
		click(t, tt, "review-10419-restart-round59.md")
		shot(tt, "mac-"+l+"-1-opening")
		asks := fileAsks(sent)
		ref := h.fileRef([]byte(reportMD(lang == i18n.ZH)), "text/markdown", "review-10419-restart-round59.md")
		app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[len(asks)-1].ID, OK: true, File: &ref})
		tt.Frame()
		tt.Frame()
		shot(tt, "mac-"+l+"-2-opened")
		app.fileView.open = false
		tt.Frame()
		for _, why := range []string{"missing", "outside", "too_big", "offline"} {
			click(t, tt, "review-10419-restart-round59.md")
			asks = fileAsks(sent)
			app.Receive(protocol.ServerFrame{T: "file_open", ID: asks[len(asks)-1].ID, WbError: why})
			tt.Frame()
			shot(tt, "mac-"+l+"-3-"+why)
			app.fileView.open = false
			tt.Frame()
		}
	}
}

// D1093: a small file comes whole with its answer and is read with no fetch; the same link opens
// its last copy at once, a changed file replaces it, a computer away leaves it, a gone file says so.
func TestLinkedFileInlineAndAgain(t *testing.T) {
	app, sent, h := linkApp(t, i18n.ZH)
	inline := func(words string) (*protocol.MediaRef, string) {
		ref := h.fileRef([]byte(words), "text/markdown", "review.md")
		return &ref, base64.StdEncoding.EncodeToString([]byte(words))
	}
	last := func() string { a := fileAsks(sent); return a[len(a)-1].ID }
	one, b1 := inline("# One")
	two, b2 := inline("# Two")
	h.srv.Close() // nothing can be fetched: only what came along

	app.OpenFileLink(linkPath, "t1")
	app.Receive(protocol.ServerFrame{T: "file_open", ID: last(), OK: true, File: one, Inline: b1})
	if fv := app.fileView; fv.loading || fv.failed || fv.text != "# One" {
		t.Fatalf("the inline file: loading %v failed %v %q", fv.loading, fv.failed, fv.text)
	}

	app.fileView = nil
	app.OpenFileLink(linkPath, "t1")
	if fv := app.fileView; fv == nil || fv.link != "" || fv.loading || fv.text != "# One" {
		t.Fatalf("the second open waited: %+v", fv)
	}
	app.Receive(protocol.ServerFrame{T: "file_open", ID: last(), OK: true, File: two, Inline: b2})
	if app.fileView.text != "# Two" {
		t.Fatalf("the newer copy: %q", app.fileView.text)
	}

	app.fileView = nil
	app.OpenFileLink(linkPath, "t1")
	app.Receive(protocol.ServerFrame{T: "file_open", ID: last(), WbError: "offline"})
	if fv := app.fileView; fv.text != "# Two" || fv.linkErr != "" {
		t.Fatalf("a computer away hid the copy: %+v", fv)
	}

	app.fileView = nil
	app.OpenFileLink(linkPath, "t1")
	app.Receive(protocol.ServerFrame{T: "file_open", ID: last(), WbError: "missing"})
	if fv := app.fileView; fv.link != linkPath || fv.linkErr != "missing" {
		t.Fatalf("a gone file: %+v", fv)
	}
}
