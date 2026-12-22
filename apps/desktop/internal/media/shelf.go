package media

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

// Shelf (D1094) keeps the files and pictures fetched from the home on this
// Mac's disk, by id. An id is the sha256 of the bytes, so a kept copy is
// never out of date, and one that no longer matches is thrown away. It
// lives in the app's cache folder (macOS may empty it), private to this
// user, within Cap bytes, the ones used longest ago leaving first.
type Shelf struct {
	Dir string
	Cap int64

	mu   sync.Mutex
	size int64 // -1 until counted
}

// NewShelf is a shelf in dir ("" keeps nothing).
func NewShelf(dir string, cap int64) *Shelf { return &Shelf{Dir: dir, Cap: cap, size: -1} }

// SumID is the id of these bytes on every home.
func SumID(b []byte) string {
	s := sha256.Sum256(b)
	return hex.EncodeToString(s[:])
}

func (s *Shelf) path(id string) string {
	if s == nil || s.Dir == "" || len(id) != 64 {
		return ""
	}
	for _, r := range id {
		if (r < '0' || r > '9') && (r < 'a' || r > 'f') {
			return ""
		}
	}
	return filepath.Join(s.Dir, id)
}

// Get is the kept bytes of id, or nil.
func (s *Shelf) Get(id string) []byte {
	p := s.path(id)
	if p == "" {
		return nil
	}
	b, err := os.ReadFile(p)
	if err != nil {
		return nil
	}
	if SumID(b) != id {
		_ = os.Remove(p)
		return nil
	}
	now := time.Now()
	_ = os.Chtimes(p, now, now) // used just now: the last to leave
	return b
}

// Put keeps b when it really is id's bytes.
func (s *Shelf) Put(id string, b []byte) {
	p := s.path(id)
	if p == "" || len(b) == 0 || int64(len(b)) > s.Cap || SumID(b) != id {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, err := os.Stat(p); err == nil {
		return
	}
	if os.MkdirAll(s.Dir, 0o700) != nil {
		return
	}
	f, err := os.CreateTemp(s.Dir, ".new-") // 0600
	if err != nil {
		return
	}
	_, err = f.Write(b)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err == nil {
		err = os.Rename(f.Name(), p)
	}
	if err != nil {
		_ = os.Remove(f.Name())
		return
	}
	if s.size >= 0 {
		s.size += int64(len(b))
	}
	if s.size < 0 || s.size > s.Cap {
		s.prune()
	}
}

// prune counts what is kept and lets the oldest go, down to 4/5 of Cap.
func (s *Shelf) prune() {
	type kept struct {
		p    string
		n    int64
		used time.Time
	}
	var all []kept
	s.size = 0
	es, _ := os.ReadDir(s.Dir)
	for _, e := range es {
		st, err := e.Info()
		if err != nil || !st.Mode().IsRegular() {
			continue
		}
		p := filepath.Join(s.Dir, e.Name())
		if e.Name()[0] == '.' { // a write cut short by a quit
			if time.Since(st.ModTime()) > time.Hour {
				_ = os.Remove(p)
			}
			continue
		}
		all = append(all, kept{p, st.Size(), st.ModTime()})
		s.size += st.Size()
	}
	if s.size <= s.Cap {
		return
	}
	sort.Slice(all, func(i, j int) bool { return all[i].used.Before(all[j].used) })
	for _, k := range all {
		if s.size <= s.Cap/5*4 {
			return
		}
		if os.Remove(k.p) == nil {
			s.size -= k.n
		}
	}
}

// Clear forgets everything kept (this Mac leaves that home).
func (s *Shelf) Clear() {
	if s == nil || s.Dir == "" {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	es, _ := os.ReadDir(s.Dir)
	for _, e := range es {
		if s.path(e.Name()) != "" || filepath.Base(e.Name())[0] == '.' {
			_ = os.Remove(filepath.Join(s.Dir, e.Name()))
		}
	}
	s.size = 0
}
