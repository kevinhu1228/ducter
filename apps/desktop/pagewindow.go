package main

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #395: an HTML file read as the page it is, in the file viewer. The page
// is someone else's (a task made it, or the person was sent it): a web
// view whose page is untrusted (MyGo's Untrusted: no Go methods, no window,
// no download, no other origin) on a scheme of its own, ducter-page://<token>/,
// one random token per open file, served from Go with the same policy as on
// the web and a sandbox header (an opaque origin: no storage, nothing of
// its own scheme's). A link the person clicks opens in the browser, never
// in Ducter; a page's own script that navigates or opens a window without
// a click goes nowhere.

// pageHeaderCSP is the page's whole policy as a header: the shared policy
// (protocol.PageCSP, PAGE_CSP in packages/protocol/src/page-view.ts) and
// the sandbox. page_view_test.go holds both to it.
const pageHeaderCSP = protocol.PageCSP + "; sandbox " + protocol.PageSandbox

// D-PENDING-HTMLFAST: the web view is made the moment the sheet opens, and
// its page's scheme waits for the file's bytes while they come from the
// home: a fresh web view takes its own second or more to start, which now
// runs beside the fetch, not after it.
type pageDoc struct {
	ready chan struct{}
	once  sync.Once
	doc   []byte // nil once ready: the file couldn't be fetched
}

func newPageDoc() *pageDoc { return &pageDoc{ready: make(chan struct{})} }

// give hands the page its bytes (nil: there are none), once.
func (p *pageDoc) give(doc []byte) {
	p.once.Do(func() {
		p.doc = doc
		close(p.ready)
	})
}

// pageWait is how long the page's scheme waits for the file's bytes.
var pageWait = time.Minute

var (
	pagesMu sync.Mutex
	pages   = map[string]*pageDoc{}
)

// pageHeaders sets what every answer on the page's scheme carries.
func pageHeaders(h http.Header) {
	h.Set("Content-Security-Policy", pageHeaderCSP)
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
}

// servePage answers the page's scheme: its document at /, nothing else.
func servePage(w http.ResponseWriter, r *http.Request) {
	pageHeaders(w.Header())
	pagesMu.Lock()
	p, ok := pages[r.URL.Host]
	pagesMu.Unlock()
	if !ok || r.Method != http.MethodGet || (r.URL.Path != "/" && r.URL.Path != "") {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	select { // the bytes may still be on their way from the home
	case <-p.ready:
	case <-r.Context().Done():
		return
	case <-time.After(pageWait):
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	if p.doc == nil {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html")
	_, _ = w.Write(p.doc)
}

// installPages serves the pages' scheme (before any window, as a scheme
// must be).
func installPages() {
	_ = mygo.Protocol.HandleFunc("ducter-page", servePage)
}

// pageViewIn makes the web view a page is read in, in win's native UI,
// before its bytes are here: the func it gives back hands them over.
func pageViewIn(win *mygo.Window, open func(string) error) func() (ui.NativeWebView, func([]byte), func()) {
	return func() (ui.NativeWebView, func([]byte), func()) {
		b := make([]byte, 16)
		_, _ = rand.Read(b)
		tok := "p" + hex.EncodeToString(b)
		doc := newPageDoc()
		pagesMu.Lock()
		pages[tok] = doc
		pagesMu.Unlock()
		let := func() {
			doc.give(nil)
			pagesMu.Lock()
			delete(pages, tok)
			pagesMu.Unlock()
		}
		web, err := win.NewWebView(mygo.WebViewOptions{
			URL:             "ducter-page://" + tok + "/",
			Page:            mygo.PageOptions{Untrusted: true},
			BackgroundColor: "#ffffff",
		})
		if err != nil {
			log.Printf("ducter: a page's web view: %v", err)
			let()
			return nil, nil, nil
		}
		pg := web.Page()
		// A link the person clicked goes to the browser; nothing else moves the page.
		pg.OnWillNavigate(func(e *mygo.NavigateEvent) {
			e.PreventDefault()
			if u := protocol.PageOutside(e.URL); u != "" && e.UserInitiated && open != nil {
				go func() { _ = open(u) }()
			}
		})
		pg.SetWindowOpenHandler(func(req mygo.WindowOpenRequest) *mygo.WindowOptions {
			if u := protocol.PageOutside(req.URL); u != "" && req.UserInitiated && open != nil {
				go func() { _ = open(u) }()
			}
			return nil
		})
		return web, doc.give, func() {
			let()
			web.Destroy()
		}
	}
}
