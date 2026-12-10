package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The release run on hel 2026-12-10 (mem-release, 732hkw6y): its title is the raw
// Slack post, its last report 15:18, its newest checkpoint 15:56.
const (
	runLiveTitle = "Siwei（wey-gu 本人） 在 #release：发一个 rc 然后 尽快 promote 到 GA 请你先把 13309"
	runLiveNow   = "M3 恢复后继续；未推 release branch/tag，仍准备 RC。"
)

// runLiveTasks is the author's Tasks with Mem release's round at work, as the
// home says it (D988); run nil is the card before this change.
func runLiveTasks(t *testing.T, w int, dark bool, lang i18n.Lang, run *protocol.KeepItemRun) (*App, *ui.Tester) {
	t.Helper()
	app, tt := authorSidebar(t, w, dark)
	app.L = i18n.New(lang)
	oh := *app.S.OnHand
	now := time.Now()
	c := protocol.TaskCard{TaskID: "rel", Persona: "default", Title: runLiveTitle, Harness: "codex", Attention: protocol.Working, Residency: "hot",
		OpenedAt: now.Add(-3 * time.Hour).UTC().Format(time.RFC3339Nano), UpdatedAt: now.Add(-time.Minute).UTC().Format(time.RFC3339Nano)}
	if run != nil && run.State == "away" {
		c.Residency, c.Attention, c.Reason = "offline", protocol.Blocked, "device:unreachable:Macbook Pro M3"
	}
	oh.Tasks = append(append([]protocol.TaskCard{}, oh.Tasks...), c)
	keeps := append([]protocol.KeepSheet{}, oh.Keeps...)
	for i := range keeps {
		if keeps[i].ID == "k5" {
			keeps[i].TaskIDs = []string{"rel"}
			keeps[i].Items = []protocol.KeepItem{{TaskID: "rel", Title: runLiveTitle, At: "work", Run: run}}
			keeps[i].Wakes = []protocol.KeepWake{{Kind: "arrives"}}
			keeps[i].Running = run != nil && run.State != "away" // the home's word: a round at work
		}
	}
	oh.Keeps = keeps
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	app.Route = RouteOnHand
	return app, tt
}

func runAt(ago time.Duration) string { return time.Now().Add(-ago).UTC().Format(time.RFC3339Nano) }

// D988: an Auto's row and card say what its round is doing now,
// moving or away, never its beat alone or a report older than its checkpoint.
func TestAutoRoundLiveState(t *testing.T) {
	app, tt := runLiveTasks(t, 1400, false, i18n.ZH, &protocol.KeepItemRun{State: "moving", Now: runLiveNow, At: runAt(4 * time.Minute)})
	sbSettle(tt)
	k := app.keepSheetByID("k5")
	_, right, second, _ := app.sbRowWords(sbItem{keep: k})
	if right != "正在做" || second != runLiveNow {
		t.Fatalf("the Auto's row says %q / %q", right, second)
	}
	if !hasText(tt, runLiveNow) {
		t.Fatalf("Tasks doesn't say what the round is doing now: %q", tt.Texts())
	}

	app, tt = runLiveTasks(t, 1400, false, i18n.ZH, &protocol.KeepItemRun{State: "away", Computer: "Macbook Pro M3", Now: runLiveNow, At: runAt(20 * time.Minute)})
	sbSettle(tt)
	_, right, _, _ = app.sbRowWords(sbItem{keep: app.keepSheetByID("k5")})
	if right != "这一轮没响应" {
		t.Fatalf("an away computer reads %q", right)
	}
	// D988: the card's head follows the round away, never 随叫随到 beside 没响应.
	if b := app.keepBeat(app.keepSheetByID("k5")); b != "这一轮在 Macbook Pro M3 上，它没响应" {
		t.Fatalf("an away round's head reads %q", b)
	}
	if hasText(tt, "随叫随到") {
		t.Fatalf("the head still says it is on call beside a round away: %q", tt.Texts())
	}

	// Asking the person still wins the row's second line.
	app, _ = runLiveTasks(t, 1400, false, i18n.ZH, &protocol.KeepItemRun{State: "moving", Now: runLiveNow})
	k = app.keepSheetByID("k5")
	k.Asks = 1
	if _, _, second, _ := app.sbRowWords(sbItem{keep: k}); !strings.Contains(second, "1") {
		t.Fatalf("an ask is the row's line: %q", second)
	}
}

// DUCTER_RUNLIVE_SHOTS=<dir> go test ./internal/views -run AutoRoundLiveShots
func TestAutoRoundLiveShots(t *testing.T) {
	dir := os.Getenv("DUCTER_RUNLIVE_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_RUNLIVE_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	states := []struct {
		name string
		run  *protocol.KeepItemRun
	}{
		{"before", nil},
		{"moving", &protocol.KeepItemRun{State: "moving", Now: runLiveNow, At: runAt(4 * time.Minute)}},
		{"resting", &protocol.KeepItemRun{State: "resting", Now: "检查 RC 预检所需的子模块是否下载完成", At: runAt(3 * time.Minute)}},
		{"away", &protocol.KeepItemRun{State: "away", Computer: "Macbook Pro M3", Now: runLiveNow, At: runAt(20 * time.Minute)}},
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				for _, s := range states {
					if lang == i18n.EN && s.name != "moving" && s.name != "away" {
						continue
					}
					paper := map[bool]string{false: "light", true: "dark"}[dark]
					app, tt := runLiveTasks(t, w, dark, lang, s.run)
					_ = app
					sbSettle(tt)
					name := fmt.Sprintf("mac-%s-%s-%d-%s", s.name, lang, w, paper)
					write := func(n string) {
						f, err := os.Create(filepath.Join(dir, n+".png"))
						if err != nil {
							t.Fatal(err)
						}
						defer f.Close()
						_ = png.Encode(f, tt.Image())
					}
					write(name)
					// The board's Auto card, below the first screen: the window made tall.
					tt.SetSize(w, 1900)
					sbSettle(tt)
					write(name + "-board")
					tt.SetSize(w, 900)
					sbSettle(tt)
					if w == 1400 {
						tt.SetScale(2)
						sbSettle(tt)
						write(name + "-2x")
						tt.SetScale(1)
					}
				}
			}
		}
	}
}
