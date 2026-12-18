package views

// D969, D1022: 小判断交给 / Quick calls go to, a row of Settings › 伙伴 › 更多, drawn
// wherever quick calls are made (a chat app linked, or several partners). Opened: your cheapest
// model or Jev (a preview), the choice shown once the person's TypeSafe key is kept; before, the key
// field. The key is kept on the home and never sent back; 移除密钥 / Remove key asks in place.
// The web's: channels.tsx DecideRows.

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// decideShown is whether the row is drawn.
func (a *App) decideShown(st *protocol.Settings) bool {
	return st != nil && st.Decide != nil && st.Decide.Offered
}

// decideState is the closed row's line: where quick calls go now.
func (a *App) decideState(st *protocol.Settings) string {
	if st != nil && st.Decide != nil && st.Decide.Jev {
		return a.L.T("decide.pick.jev")
	}
	return a.L.T("decide.pick.model")
}

func (a *App) decideRows(c *ui.Context, st *protocol.Settings) {
	t := a.T
	// 更多's rows carry no tile column: the foot and the ask start on the text edge.
	prev := a.settings.bareCol
	a.settings.bareCol = true
	defer func() { a.settings.bareCol = prev }()
	d := st.Decide
	s := &a.chats
	if d.Key {
		line := a.L.T("decide.line")
		if d.Jev {
			line = a.L.T("decide.on")
		}
		sel := 0
		if d.Jev {
			sel = 1
		}
		a.choiceRow(c, "decide", false, nil, a.L.T("decide.who"), line, func() {
			if i := a.fewOrPill(c, "decide-pick", a.L.T("decide.who"), []string{a.L.T("decide.pick.model"), a.L.T("decide.pick.jev")}, sel); i >= 0 && i != sel {
				v := i == 1
				d.Jev = v
				a.SetSettings(protocol.SettingsPatch{Decide: &protocol.DecidePatch{Jev: &v}})
				if v {
					a.say("decide", a.L.T("said.decide.on"))
				} else {
					a.say("decide", a.L.T("said.decide.off"))
				}
			}
		})
		if s.decideAsk {
			keep, forget := a.confirmRow(c, "decide-forget", a.L.T("decide.key.forget.ask"), a.L.T("card.stop.keep"), a.L.T("decide.key.forget"), a.L.T("decide.key"))
			if keep {
				s.decideAsk = false
			}
			if forget {
				s.decideAsk = false
				empty := ""
				d.Key, d.Jev = false, false
				a.SetSettings(protocol.SettingsPatch{Decide: &protocol.DecidePatch{Key: &empty}})
				a.say("decide", a.L.T("said.decide.key.off"))
			}
		} else {
			a.chatFoot(c, "decide", a.L.T("decide.key.kept"), func() {
				if a.quietDanger(c, "decide-forget", a.L.T("decide.key.forget"), a.L.T("decide.key")) {
					s.decideAsk = true
				}
			})
		}
		a.saidLine(c, "decide")
		return
	}
	a.row(c, "decide", a.L.T("decide.who"), a.L.T("decide.nokey"), nil)
	a.chatBody(c, "decide-key", func() {
		a.chatField(c, "decide-key", a.L.T("decide.key"), &s.decideKey, a.L.T("decide.key.placeholder"))
	})
	a.chatFoot(c, "decide-save", a.L.T("decide.key.kept"), func() {
		key := strings.TrimSpace(s.decideKey)
		if a.buttonFor(c, a.L.T("decide.key.save"), a.L.T("decide.key"), btnPrimary, t.ControlMD, t.Surface) && key != "" {
			d.Key = true
			a.SetSettings(protocol.SettingsPatch{Decide: &protocol.DecidePatch{Key: &key}})
			s.decideKey = ""
			a.say("decide", a.L.T("said.decide.key.on"))
		}
	})
	a.saidLine(c, "decide")
}
