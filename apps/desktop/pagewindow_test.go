package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// put holds a page's bytes under tok for one test.
func put(t *testing.T, tok string, doc []byte) *pageDoc {
	p := newPageDoc()
	if doc != nil {
		p.give(doc)
	}
	pagesMu.Lock()
	pages[tok] = p
	pagesMu.Unlock()
	t.Cleanup(func() {
		pagesMu.Lock()
		delete(pages, tok)
		pagesMu.Unlock()
	})
	return p
}

// #395: the page's scheme answers its document only under the policy and
// the sandbox, and nothing for a token it doesn't hold.
func TestServePageHeaders(t *testing.T) {
	put(t, "ptest", []byte("<!doctype html><p>coverage</p>"))
	for _, c := range []struct {
		url    string
		method string
		code   int
	}{
		{"ducter-page://ptest/", http.MethodGet, 200},
		{"ducter-page://ptest/other.html", http.MethodGet, 404},
		{"ducter-page://nope/", http.MethodGet, 404},
		{"ducter-page://ptest/", http.MethodPost, 404},
	} {
		w := httptest.NewRecorder()
		servePage(w, httptest.NewRequest(c.method, c.url, nil))
		if w.Code != c.code {
			t.Errorf("%s %s: %d, want %d", c.method, c.url, w.Code, c.code)
		}
		csp := w.Header().Get("Content-Security-Policy")
		if !strings.Contains(csp, "sandbox allow-scripts") || strings.Contains(csp, "allow-same-origin") || !strings.Contains(csp, "connect-src 'none'") {
			t.Errorf("%s: policy %q", c.url, csp)
		}
		if w.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: no nosniff", c.url)
		}
	}
}

// D-PENDING-HTMLFAST: the web view asks for its page before the bytes are
// here; the scheme waits for them, answers nothing when they never come
// (a failed fetch, the sheet closed) or after pageWait.
func TestServePageWaitsForBytes(t *testing.T) {
	p := put(t, "pwait", nil)
	done := make(chan *httptest.ResponseRecorder)
	go func() {
		w := httptest.NewRecorder()
		servePage(w, httptest.NewRequest(http.MethodGet, "ducter-page://pwait/", nil))
		done <- w
	}()
	select {
	case <-done:
		t.Fatal("answered before the bytes came")
	case <-time.After(50 * time.Millisecond):
	}
	p.give([]byte("<!doctype html><p>late</p>"))
	p.give([]byte("again")) // once only
	if w := <-done; w.Code != 200 || w.Body.String() != "<!doctype html><p>late</p>" {
		t.Errorf("after the bytes: %d %q", w.Code, w.Body.String())
	}

	put(t, "pfail", nil).give(nil)
	w := httptest.NewRecorder()
	servePage(w, httptest.NewRequest(http.MethodGet, "ducter-page://pfail/", nil))
	if w.Code != 404 {
		t.Errorf("no bytes: %d", w.Code)
	}

	old := pageWait
	pageWait = 20 * time.Millisecond
	t.Cleanup(func() { pageWait = old })
	put(t, "pslow", nil)
	w = httptest.NewRecorder()
	servePage(w, httptest.NewRequest(http.MethodGet, "ducter-page://pslow/", nil))
	if w.Code != 404 {
		t.Errorf("never came: %d", w.Code)
	}
}
