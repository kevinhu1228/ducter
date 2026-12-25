package views

import (
	"encoding/json"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

const goesCard = `{"decisionId":"d_w","taskId":"t1","question":"把排好的日程回给场地方吗？\n\n收件人：venue@example.com\n\n你好，日程见附件。","goLabel":"发给场地方","defaultOption":"hold","reversible":false,"direct":true,
"write":{"connection":"Gmail","action":"gmail.reply_to_thread","ask":"把排好的日程回给场地方吗？他们周五前要定灯光。","goes":{"facts":[{"label":"收件人","value":"venue@example.com"},{"label":"抄送","value":"sam@example.com"},{"label":"主题","value":"Re: 12 月 28 日的场地"}],"text":"你好，\n\n日程排好了，见附件。九点进场，十点开始，五点前收完。\n\n谢谢！"}}}`

// D1134: a mail's card asks once and shows who it goes to and its exact words
// apart from the question in the conversation; in Tasks its row only opens it (D1154).
func TestGoesOutBox(t *testing.T) {
	for _, dark := range []bool{false, true} {
		for _, at := range []Route{RouteConversation, RouteOnHand} {
			app, _, tt := todoApp(t, i18n.ZH, 1000, 800)
			tt.SetDark(dark)
			var body protocol.Decision
			if err := json.Unmarshal([]byte(goesCard), &body); err != nil {
				t.Fatal(err)
			}
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
				ev(protocol.TaskStream("t1"), protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t1", Title: "排分享会的日程", Harness: "codex"}),
				ev("channel", protocol.KindDecision, body),
			}})
			board := todoBoard(i18n.ZH)
			board.OnHand.Tasks = []protocol.TaskCard{{TaskID: "t1", Title: "排分享会的日程", Place: protocol.Place{Kind: "none"}, Harness: "codex", Attention: protocol.NeedsYou,
				OpenedAt: "2026-12-24T09:00:00Z", UpdatedAt: "2026-12-24T10:00:00Z", PendingDecision: &protocol.PendingDecision{AskedAt: "2026-12-24T10:00:00Z", Decision: body}}}
			app.Receive(board)
			d := app.S.Decisions["d_w"]
			if d == nil || strings.Contains(d.Question, "收件人") {
				t.Fatalf("the question carries what goes out: %+v", d)
			}
			app.Route = at
			todoFrames(tt, 8)
			all := strings.Join(tt.Texts(), " | ")
			wants := []string{"他们周五前要定灯光", "venue@example.com", "sam@example.com", "九点进场"}
			if at == RouteOnHand {
				wants = []string{"他们周五前要定灯光", "打开看看"}
				if hasText(tt, "好，发给场地方") || hasText(tt, "发给场地方") {
					t.Errorf("a mail's row sends it unread: %q", all)
				}
			}
			for _, want := range wants {
				if !strings.Contains(all, want) {
					t.Errorf("route %v dark %v: missing %q", at, dark, want)
				}
			}
			if dir := os.Getenv("GOES_SHOTS"); dir != "" {
				name := map[bool]string{false: "l", true: "d"}[dark] + map[bool]string{false: "-conv", true: "-tasks"}[at == RouteOnHand]
				f, err := os.Create(filepath.Join(dir, "goes-"+name+".png"))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, tt.Image())
				f.Close()
			}
		}
	}
}
