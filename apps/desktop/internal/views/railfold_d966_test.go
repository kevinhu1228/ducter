package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// authorTasks is the author's Tasks on 2026-12-10 (research/308): 36 tasks, 7 in
// mem, 29 in no project, 22 of them an hourly Auto's rounds finished today, two
// waits, five Autos on.
func authorTasks(t *testing.T, w int, dark bool) (*App, *ui.Tester) {
	t.Helper()
	{
		app, _ := iaApp(t, i18n.ZH)
		app.Status = client.Connected
		app.LocaleFixed = true
		app.S.Welcomed = true
		// A fixed evening today: the fixture's "4 hours ago" stays today whenever the suite runs
		// (it failed every night between 00:00 and ~11:00, when those tasks landed on yesterday).
		y, mo, d := time.Now().Date()
		now := time.Date(y, mo, d, 20, 0, 0, 0, time.Local)
		app.Now = func() time.Time { return now }
		at := func(ago time.Duration) string { return now.Add(-ago).UTC().Format(time.RFC3339Nano) }
		var cards []protocol.TaskCard
		var roundIDs []string
		card := func(id, title, proj string, att protocol.Attention, ago time.Duration, said string) {
			c := protocol.TaskCard{TaskID: id, Persona: "default", Title: title, Harness: "claude-code", Attention: att, Residency: "warm",
				OpenedAt: at(ago + 40*time.Minute), UpdatedAt: at(ago)}
			if proj != "" {
				c.ProjectKey, c.ProjectName, c.Project = "github.com/nowledge-co/"+proj, proj, proj
			}
			if said != "" {
				c.LastReport = &protocol.Report{TaskID: id, State: "done", Summary: said}
			}
			cards = append(cards, c)
		}
		for i := 0; i < 22; i++ {
			h := 11 - i
			day := 10
			if h < 0 {
				h += 24
				day = 9
			}
			id := fmt.Sprintf("r%02d", i)
			roundIDs = append(roundIDs, id)
			card(id, fmt.Sprintf("12月%d日 %02d:51的nowledge-co 自动 PR 评审", day, h), "", protocol.Done, time.Duration(i)*time.Hour+20*time.Minute,
				"本轮看了 3 个开着的 PR：#13190 的 CI 全过，已经批准；#13188 还在等 Tide；#13175 和 #13151 重复，建议关掉一个。")
		}
		card("s1", "Siwei 在 #release：再发一个 rc 一切 OK 就 GA 版本应该是 134 ，新…", "", protocol.Done, 3*time.Hour, "rc 0.10.134-rc.2 已经打好 tag，release notes 草稿在 #release 里。")
		card("s2", "“Mem release”准备好了吗", "", protocol.Done, 4*time.Hour, "在 Macbook Pro M3 上缺 xcodebuild 的签名身份，其余都齐了。")
		card("s3", "修好「Mem release」的文件", "", protocol.Done, 5*time.Hour, "改好了 auto/mem-release.md 的两处步骤，PR 已经开了。")
		card("s4", "研究一次提示连接所有本地 AI 的可行性", "", protocol.Done, 6*time.Hour, "写完了调研，结论是可以做，但需要每个客户端各自的 MCP 配置路径。")
		card("s5", "12月10日 08:30的每天找值得你出面的讨论", "", protocol.Done, 3*time.Hour, "今天有两条值得你回：HN 上关于本地记忆的讨论，和 r/LocalLLaMA 的一个问题。")
		card("s6", "12月10日 09:00的大模型记忆与持续学习前沿", "", protocol.Done, 2*time.Hour, "今天有 4 篇新论文，最值得看的是关于长期记忆压缩的那篇。")
		card("s7", "调研 agent 接入 X、Reddit、HN 的正规方式", "", protocol.Done, 7*time.Hour, "X 的 API 要付费档，Reddit 和 HN 可以用公开接口。")
		card("m1", "Connect every local AI tool from one pasted prompt", "mem", protocol.Working, 2*time.Minute, "")
		card("m2", "跟进 Mem #13193 复审与 Tide 自动合并", "mem", protocol.Blocked, 10*time.Minute, "在等 Tide 合并，CI 都过了。")
		card("m3", "跟进 Mem #13118 的 Threads 菜单评审与自动合并", "mem", protocol.Blocked, 30*time.Minute, "在等 Weizhen 看。")
		card("m4", "用 Opus 研究与设计 Nowledge Mem 2026 Wrapped", "mem", protocol.Done, 8*time.Hour, "设计稿和成本核算都在 PR 里。")
		card("m5", "重做 Wrapped 年度洞察与桌面设计，核算落地成本", "mem", protocol.Done, 9*time.Hour, "做完了。")
		card("m6", "#641 重复的 PR，可关", "mem", protocol.Done, 10*time.Hour, "和 #640 重复，已经评论说明。")
		card("m7", "窄侧栏下更新提示被遮挡（#11564）", "mem", protocol.Done, 11*time.Hour, "修好了，PR #11580 已合并。")
		var keeps []protocol.KeepSheet
		keeps = append(keeps, protocol.KeepSheet{ID: "k1", Title: "nowledge-co 自动 PR 评审", Life: "on", Run: "fresh", RoundsRun: 179, TaskIDs: roundIDs, Week: 168, EveryMs: 3600_000, NextAt: at(-50 * time.Minute), Since: at(240 * time.Hour)})
		keeps = append(keeps, protocol.KeepSheet{ID: "k2", Title: "Nowledge Mem PR Babysitter", Life: "on", Run: "perItem", RoundsRun: 1197, Week: 300, Since: at(300 * time.Hour)})
		keeps = append(keeps, protocol.KeepSheet{ID: "k3", Title: "大模型记忆与持续学习前沿", Life: "on", Run: "fresh", RoundsRun: 32, TaskIDs: []string{"s6"}, Week: 7, Since: at(500 * time.Hour)})
		keeps = append(keeps, protocol.KeepSheet{ID: "k4", Title: "每天找值得你出面的讨论", Life: "on", Run: "fresh", RoundsRun: 13, TaskIDs: []string{"s5"}, Week: 7, Since: at(300 * time.Hour)})
		keeps = append(keeps, protocol.KeepSheet{ID: "k5", Title: "Mem release", Life: "on", Run: "perItem", Week: 2, Since: at(100 * time.Hour)})
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: cards, Keeps: keeps}})
		tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.SetDark(dark)
		return app, tt
	}
}

// D966 (a): beside an opened task none of an hourly Auto's 22 rounds is a row.
func TestRailFoldsAutoRounds(t *testing.T) {
	app, tt := authorTasks(t, 1400, false)
	app.OpenTask("s1")
	for i := 0; i < 6; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if hasTextLike(tt.Texts(), "日 10:51") || hasTextLike(tt.Texts(), "日 09:51") {
		t.Fatalf("a round of the Auto is a rail row: %q", tt.Texts())
	}
	if !hasText(tt, "Auto") { // D1154: the Autos stand behind one row
		t.Fatalf("no Auto in the rail: %q", tt.Texts())
	}
	for _, id := range app.railOrder() {
		if len(id) == 3 && id[0] == 'r' {
			t.Fatalf("⌘⇧] walks a round: %s", id)
		}
	}
}

// DUCTER_SIDEBAR_SHOTS=<dir> go test ./internal/views -run RailFoldShots
func TestRailFoldShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, w := range []int{1000, 1150, 1400} {
		for _, dark := range []bool{false, true} {
			paper := map[bool]string{false: "light", true: "dark"}[dark]
			app, tt := authorTasks(t, w, dark)
			save := func(name string) {
				for i := 0; i < 6; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				f, err := os.Create(filepath.Join(dir, name+".png"))
				if err != nil {
					t.Fatal(err)
				}
				defer f.Close()
				_ = png.Encode(f, tt.Image())
			}
			app.OpenTask("s1")
			save(fmt.Sprintf("opened-%d-%s", w, paper))
			if w == 1400 {
				tt.SetScale(2)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				img := tt.Image()
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("rail-%d-%s-2x.png", w, paper)))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, img.SubImage(image.Rect(0, 380*2, 320*2, 720*2)))
				f.Close()
				tt.SetScale(1)
			}
		}
	}
}
