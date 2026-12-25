package views

// D969, D1022, D1158: 小判断 / Quick calls, a row of Settings › 伙伴 › 更多, drawn wherever quick
// calls are made (a chat app linked, or several partners). Opened: your cheapest model, Jev or
// Gemini (previews), each typed one with the person's own key. Picking one with no key yet opens
// its key field and changes nothing; saving the key switches to it. A key is kept on the home and
// never sent back; 移除密钥 / Remove key asks in place. The web's: quick-calls.tsx DecideRows.

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// decideShown is whether the row is drawn.
func (a *App) decideShown(st *protocol.Settings) bool {
	return st != nil && st.Decide != nil && st.Decide.Offered
}

// decideName is what a typed one is called once chosen, decideKeyOf whose key it takes: their own
// names, the same in every language.
var (
	decideName  = map[string]string{"jev": "Jev", "gemini": "Gemini"}
	decideKeyOf = map[string]string{"jev": "TypeSafe", "gemini": "Gemini"}
	decideLine  = map[string]string{"model": "decide.line", "jev": "decide.on", "gemini": "decide.on.gemini"}
)

// decideState is the closed row's line: who makes the quick calls now.
func (a *App) decideState(st *protocol.Settings) string {
	if st == nil {
		return a.L.T("decide.pick.model")
	}
	return a.L.T("decide.pick." + st.Decide.By())
}

// decideUse shows the choice at once and gives the patch for it. An older home knows only `jev`.
func decideUse(d *protocol.DecideSettings, by string) *protocol.DecidePatch {
	jev := by == "jev"
	d.Jev = jev
	if d.Backend == "" {
		return &protocol.DecidePatch{Jev: &jev}
	}
	d.Backend = by
	return &protocol.DecidePatch{Backend: by}
}

// decideKeySet puts a key's text ("" removes it) in the patch, and whether one is kept on the settings shown.
func decideKeySet(d *protocol.DecideSettings, p *protocol.DecidePatch, by, key string) {
	if by == "jev" {
		p.Key, d.Key = &key, key != ""
	} else {
		p.GeminiKey, d.GeminiKey = &key, key != ""
	}
}

func (a *App) decideRows(c *ui.Context, st *protocol.Settings) {
	t := a.T
	// 更多's rows carry no tile column: the foot and the ask start on the text edge.
	prev := a.settings.bareCol
	a.settings.bareCol = true
	defer func() { a.settings.bareCol = prev }()
	d := st.Decide
	s := &a.chats
	typed := []string{"jev", "gemini"}
	if d.Backend == "" {
		typed = typed[:1] // an older home is never offered a Gemini it would ignore
	}
	now := d.By()
	// A key kept meanwhile (from another window) needs no field here.
	need := s.decideWant
	if need != "" && d.Kept(need) {
		need = ""
	}
	at, line := now, decideLine[now]
	if need != "" {
		at, line = need, "decide.need."+need
	}
	all := append([]string{"model"}, typed...)
	labels, sel := make([]string, len(all)), 0
	for i, by := range all {
		labels[i] = a.L.T("decide.pick." + by)
		if by == at {
			sel = i
		}
	}
	a.choiceRow(c, "decide", false, nil, a.L.T("decide.who"), "", func() {
		i := a.fewOrPill(c, "decide-pick", a.L.T("decide.who"), labels, sel)
		if i < 0 || i == sel {
			return
		}
		by := all[i]
		s.decideKey, s.decideAsk, s.decideWant = "", "", ""
		if !d.Kept(by) {
			s.decideWant = by
			return
		}
		if by == now {
			return
		}
		a.SetSettings(protocol.SettingsPatch{Decide: decideUse(d, by)})
		if by == "model" {
			a.say("decide", a.L.T("said.decide.off"))
		} else {
			a.say("decide", a.L.T("said.decide.on", decideName[by]))
		}
	})
	// The three take most of the row: what the choice means goes under them at full width, never squeezed beside.
	a.pickFoot(c, "decide-line", a.L.T(line), false)
	if need != "" {
		about := a.L.T("decide.key", decideKeyOf[need])
		a.chatBody(c, "decide-key:"+need, func() {
			a.chatField(c, "decide-key:"+need, about, &s.decideKey, a.L.T("decide.key.placeholder"))
		})
		a.chatFoot(c, "decide-save", a.L.T("decide.key.kept", decideKeyOf[need]), func() {
			key := strings.TrimSpace(s.decideKey)
			if a.buttonFor(c, a.L.T("decide.key.save"), about, btnPrimary, t.ControlMD, t.Surface) && key != "" {
				p := decideUse(d, need)
				decideKeySet(d, p, need, key)
				a.SetSettings(protocol.SettingsPatch{Decide: p})
				s.decideKey, s.decideWant = "", ""
				a.say("decide", a.L.T("said.decide.on", decideName[need]))
			}
		})
	}
	for _, by := range typed {
		if d.Kept(by) {
			a.decideKeyFoot(c, d, by, by == now)
		}
	}
	a.saidLine(c, "decide")
}

// decideKeyFoot is a kept key's line: where it is, and 移除密钥 / Remove key, asking in place.
func (a *App) decideKeyFoot(c *ui.Context, d *protocol.DecideSettings, by string, inUse bool) {
	s := &a.chats
	about := a.L.T("decide.key", decideKeyOf[by])
	if s.decideAsk != by {
		a.chatFoot(c, "decide:"+by, a.L.T("decide.key.kept", decideKeyOf[by]), func() {
			if a.quietDanger(c, "decide-forget:"+by, a.L.T("decide.key.forget"), about) {
				s.decideAsk = by
			}
		})
		return
	}
	ask := "decide.key.forget.idle"
	if inUse {
		ask = "decide.key.forget.ask"
	}
	keep, forget := a.confirmRow(c, "decide-forget:"+by, a.L.T(ask, decideName[by]), a.L.T("card.stop.keep"), a.L.T("decide.key.forget"), about)
	if keep || forget {
		s.decideAsk = ""
	}
	if !forget {
		return
	}
	p := &protocol.DecidePatch{}
	decideKeySet(d, p, by, "")
	a.SetSettings(protocol.SettingsPatch{Decide: p})
	if !inUse {
		a.say("decide", a.L.T("said.decide.key.gone", decideKeyOf[by]))
		return
	}
	d.Jev = false
	if d.Backend != "" {
		d.Backend = "model"
	}
	a.say("decide", a.L.T("said.decide.key.off"))
}
