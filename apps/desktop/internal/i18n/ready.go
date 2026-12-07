package i18n

// D-PENDING-READY (design/auto-ready.md): 准备好了吗 / Ready check, on an Auto's
// page and a computer's card. The same keys and words as the web client's
// (apps/web/src/i18n-ready.ts).

var zhReady = Table{
	"ready.head":        "准备好了吗",
	"ready.ok":          "它要用的都准备好了",
	"ready.at":          "%s 查过",
	"ready.checking":    "正在查它要用的东西，什么都不改…",
	"ready.failed":      "这次没查完：%s",
	"ready.never":       "还没查过它要用的东西",
	"ready.again":       "再查一次",
	"ready.missing":     "还差 %d 样",
	"ready.missing.one": "还差 1 样",
	"ready.on":          "%s 上",
	"ready.you":         "只有你能",
	"ready.me":          "我来",
	"ready.me.one":      "这 1 样我来弄好，然后再查一次。",
	"ready.me.n":        "这 %d 样我来弄好，然后再查一次。",
	"ready.go":          "好",
	"ready.fixing":      "正在 %s 上弄，弄好再查一次…",
	"ready.runOn":       "在 %s 上运行",
	"ready.device":      "“%s”还没准备好",
}

var enReady = Table{
	"ready.head":        "Ready check",
	"ready.ok":          "Everything it needs is there",
	"ready.at":          "Checked %s",
	"ready.checking":    "Checking what it needs, changing nothing…",
	"ready.failed":      "This check didn't finish: %s",
	"ready.never":       "What it needs hasn't been checked yet",
	"ready.again":       "Check again",
	"ready.missing":     "%d things missing",
	"ready.missing.one": "1 thing missing",
	"ready.on":          "On %s",
	"ready.you":         "Only you",
	"ready.me":          "I can do it",
	"ready.me.one":      "I'll set this one up, then check again.",
	"ready.me.n":        "I'll set these %d up, then check again.",
	"ready.go":          "Go",
	"ready.fixing":      "Setting up %s, then checking again…",
	"ready.runOn":       "Run on %s",
	"ready.device":      "“%s” isn't ready yet",
}

func init() {
	for k, v := range zhReady {
		zh[k] = v
	}
	for k, v := range enReady {
		en[k] = v
	}
}
