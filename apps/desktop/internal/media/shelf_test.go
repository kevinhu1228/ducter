package media

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1094: a file fetched once is read from this Mac after, across launches;
// one that was changed on the disk is fetched again.
func TestShelfAnswersBeforeTheHome(t *testing.T) {
	body := bytes.Repeat([]byte("letter "), 1000)
	id := SumID(body)
	asked := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { asked++; w.Write(body) }))
	defer srv.Close()
	dir := t.TempDir()
	get := func() []byte {
		h := Home{Base: srv.URL, Shelf: NewShelf(dir, 1<<20)} // a new launch each time
		b, err := h.Fetch(context.Background(), protocol.MediaPath(id, "k"))
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	if !bytes.Equal(get(), body) || !bytes.Equal(get(), body) || asked != 1 {
		t.Fatalf("asked the home %d times", asked)
	}
	if st, _ := os.Stat(filepath.Join(dir, id)); st == nil || st.Mode().Perm() != 0o600 {
		t.Errorf("kept as %v", st)
	}
	os.WriteFile(filepath.Join(dir, id), []byte("not it"), 0o600)
	if !bytes.Equal(get(), body) || asked != 2 {
		t.Errorf("a changed copy: asked %d", asked)
	}
	// Part of a file is never kept as the whole.
	h := Home{Base: srv.URL, Shelf: NewShelf(t.TempDir(), 1<<20)}
	if b, _ := h.FetchHead(context.Background(), protocol.MediaPath(id, "k"), 10); len(b) != 10 || h.Shelf.Get(id) != nil {
		t.Errorf("a head: %d bytes, kept %v", len(b), h.Shelf.Get(id) != nil)
	}
}

func TestShelfStaysWithinItsSize(t *testing.T) {
	s := NewShelf(t.TempDir(), 1000)
	var ids []string
	for i := 0; i < 12; i++ {
		b := bytes.Repeat([]byte{byte('a' + i)}, 100)
		id := SumID(b)
		ids = append(ids, id)
		s.Put(id, b)
		at := time.Now().Add(time.Duration(i-100) * time.Minute)
		os.Chtimes(filepath.Join(s.Dir, id), at, at)
	}
	if s.Get(ids[0]) != nil || s.Get(ids[11]) == nil {
		t.Errorf("the oldest should have left and the newest stayed")
	}
	s.Clear()
	if es, _ := os.ReadDir(s.Dir); len(es) != 0 {
		t.Errorf("%d left after Clear", len(es))
	}
}
