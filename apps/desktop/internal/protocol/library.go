// D-PENDING-G4 (D835, research/271 §4.4 slices 3–4): Settings › 账号 / Accounts' three source tiles.
// One view-only frame: what each source is, its state and its count — never a contact's note, a
// note's text or a file's words. The Mac mirrors packages/protocol/src/library.ts. Its "folders"
// group would collide with ServerFrame.Folders (folder_browse), so the frame decodes on its own.
package protocol

import "encoding/json"

// LibrarySource is one allowed place: a connection of the person's, the Mac
// app's feed, or a folder they allowed. Kind: connection | mac | folder.
// State: ok | missing | error. Count is absent when the store did not count it.
type LibrarySource struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Kind  string `json:"kind"`
	State string `json:"state"`
	Count *int   `json:"count,omitempty"`
	Path  string `json:"path,omitempty"`
}

// LibraryGroup is one tile's sources and its total count.
type LibraryGroup struct {
	Sources []LibrarySource `json:"sources"`
	Count   int             `json:"count"`
}

// LibraryContacts is the contacts tile: its sources, count, and when the
// cache was last read.
type LibraryContacts struct {
	Sources     []LibrarySource `json:"sources"`
	Count       int             `json:"count"`
	RefreshedAt string          `json:"refreshedAt,omitempty"`
}

// LibraryFrame is what a library frame carried.
type LibraryFrame struct {
	Contacts LibraryContacts `json:"contacts"`
	Notes    LibraryGroup    `json:"notes"`
	Folders  LibraryGroup    `json:"folders"`
	// Home (D-PENDING-G4): the home computer's home folder, so a path shows with ~.
	Home string `json:"home,omitempty"`
}

// LibraryReq asks for the three tiles and keeps this socket subscribed.
type LibraryReq struct {
	T string `json:"t"` // "library"
}

// LibraryRefreshReq reads one tile's cache again (contacts; notes are read
// when asked).
type LibraryRefreshReq struct {
	T    string `json:"t"` // "library_refresh"
	What string `json:"what"`
}

// LibraryRootReq adds or removes one allowed folder (kind: notes | folders;
// op: add | remove). A local choice; no file is written.
type LibraryRootReq struct {
	T    string `json:"t"` // "library_root"
	Kind string `json:"kind"`
	Op   string `json:"op"`
	Path string `json:"path"`
}

// decodeLibrary reads the frame on its own: its "folders" is an object, not
// the folder_browse list ServerFrame.Folders holds.
func decodeLibrary(data []byte, f ServerFrame) (ServerFrame, error) {
	var v LibraryFrame
	if err := json.Unmarshal(data, &v); err != nil {
		return f, err
	}
	f.Library = &v
	return f, nil
}
