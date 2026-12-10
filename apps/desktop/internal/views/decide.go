package views

// D-PENDING-DECIDEPORT: 用 Jev 判断 / Decide with Jev, the last group of Settings › 聊天软件,
// drawn only while the home offers it (after E3). One switch, held off until a key is kept;
// the person's TypeSafe key pasted under it, kept on the home and never sent back; 移除密钥 /
// Remove key asks in place. The web's: channels.tsx DecideJev.

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func (a *App) decideGroup(c *ui.Context) {
	st := a.S.Settings
	if st == nil || st.Decide == nil || !st.Decide.Offered {
		return
	}
	t := a.T
	d := st.Decide
	s := &a.chats
	line := a.L.T("decide.line")
	if d.Jev {
		line = a.L.T("decide.on")
	}
	a.group(c, "decide", a.L.T("decide.head"), "", func() {
		v, ch := d.Jev, false
		a.tileRow(c, "decide", nil, a.L.T("decide.row"), line, func() {
			if !d.Key {
				a.switchControlDisabled(c, "decide", a.L.T("decide.row"), false)
				return
			}
			ch = a.switchControl(c, "decide", a.L.T("decide.row"), &v)
		})
		if ch {
			d.Jev = v
			a.SetSettings(protocol.SettingsPatch{Decide: &protocol.DecidePatch{Jev: &v}})
			if v {
				a.say("decide", a.L.T("said.decide.on"))
			} else {
				a.say("decide", a.L.T("said.decide.off"))
			}
		}
		if d.Key {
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
				return
			}
			a.chatFoot(c, "decide", a.L.T("decide.key.kept"), func() {
				if a.quietDanger(c, "decide-forget", a.L.T("decide.key.forget"), a.L.T("decide.key")) {
					s.decideAsk = true
				}
			})
			return
		}
		a.chatBody(c, "decide-key", func() {
			ui.Row(c).Gap(t.S3).Children(func() {
				ui.Box(c).Width(40).Shrink(0)
				a.chatField(c, "decide-key", a.L.T("decide.key"), &s.decideKey, a.L.T("decide.key.placeholder"))
			})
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
	})
	a.saidLine(c, "decide")
}
