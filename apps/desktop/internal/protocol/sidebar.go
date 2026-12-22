package protocol

// D966: the person's sidebar of Tasks, kept on the home (sidebar.json):
// 置顶 / Pinned in their order, each part's drag order, the parts folded,
// and 待办 / To-dos. Mirrors packages/protocol/src/sidebar.ts.

// SidebarRef names a row: Kind is "task", "group", "keep" or "project".
type SidebarRef struct {
	Kind string `json:"kind"`
	ID   string `json:"id"`
}

// SidebarTodo is a line the person jotted, theirs until handed over.
type SidebarTodo struct {
	ID         string `json:"id"`
	Text       string `json:"text"`
	At         string `json:"at"`
	GroupID    string `json:"groupId,omitempty"`
	ProjectKey string `json:"projectKey,omitempty"`
	DoneAt     string `json:"doneAt,omitempty"`
}

// SidebarView is OnHand.sidebar. Order and Folded are keyed by section:
// "pinned", "recent", "auto", "group:<id>", "project:<key>".
type SidebarView struct {
	Pins   []SidebarRef        `json:"pins"`
	Order  map[string][]string `json:"order"`
	Folded []string            `json:"folded"`
	Todos  []SidebarTodo       `json:"todos"`
	// Layouts are a group's columns of tabs in 专注 / Focus, by group id (D1092).
	Layouts map[string][][]string `json:"layouts,omitempty"`
}

// SidebarFrame is one change to the sidebar (op: pin, unpin, pins, order,
// fold, unfold, layout, todo_add, todo_edit, todo_move, todo_check, todo_uncheck,
// todo_remove, todo_hand).
type SidebarFrame struct {
	T          string       `json:"t"` // "sidebar"
	Op         string       `json:"op"`
	Ref        *SidebarRef  `json:"ref,omitempty"`
	Refs       []SidebarRef `json:"refs,omitempty"`
	Before     *SidebarRef  `json:"before,omitempty"`
	Section    string       `json:"section,omitempty"`
	IDs        []string     `json:"ids,omitempty"`
	TodoID     string       `json:"todoId,omitempty"`
	Text       string       `json:"text,omitempty"`
	GroupID    string       `json:"groupId,omitempty"`
	Cols       [][]string   `json:"cols,omitempty"`
	ProjectKey string       `json:"projectKey,omitempty"`
	ClientID   string       `json:"clientId,omitempty"`
}

// Pinned says whether this ref is in the person's pins.
func (v *SidebarView) Pinned(kind, id string) bool {
	if v == nil {
		return false
	}
	for _, p := range v.Pins {
		if p.Kind == kind && p.ID == id {
			return true
		}
	}
	return false
}
