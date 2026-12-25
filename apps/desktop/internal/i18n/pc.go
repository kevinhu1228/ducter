package i18n

import (
	"runtime"
	"strings"
	"sync"

	"github.com/wey-gu/ducter/apps/desktop/internal/keys"
)

// D1162: the Windows app says a PC's words. The tables are written for the
// Mac they were made on; here, once a table, "this Mac" becomes "this PC", a
// shortcut is said as Ctrl or Alt (internal/keys), and the few strings whose
// place or advice is another on Windows are said anew. What is about a Mac
// somewhere else (iMessage, Use the computer) keeps its words.

// OnPC reports whether the words are a Windows PC's. Tests set it before New.
var OnPC = runtime.GOOS == "windows"

func init() {
	for k, v := range (Table{
		"connect.none":   "还没有 Ducter？先装在一台 Mac 或 Linux 服务器上",
		"pc.close.title": "Ducter 还开着",
		"pc.close.body":  "需要你的时候，我会在这里告诉你。想退出，点任务栏右边的 Ducter 图标，选「退出」。",
		"pc.app.title":   "Windows 应用还是实验版",
		"pc.app.help":    "它还不会自己更新。有新版本时，从发布页下载，换掉现在这个文件。",
		"pc.app.get":     "发布页",
	}) {
		zh[k] = v
	}
	for k, v := range (Table{
		"connect.none":   "No Ducter yet? Set it up on a Mac or a Linux server first",
		"pc.close.title": "Ducter is still open",
		"pc.close.body":  "I'll tell you here when something needs you. To quit, click Ducter's icon beside the clock and choose Quit.",
		"pc.app.title":   "The Windows app is experimental",
		"pc.app.help":    "It doesn't update itself yet. For a newer version, download it from the releases page and replace this file.",
		"pc.app.get":     "Releases",
	}) {
		en[k] = v
	}
}

// pcWords are the strings said anew on Windows, by language.
var pcWords = map[Lang]Table{
	ZH: {
		"settings.menubar":       "在任务栏右边显示",
		"tray.hide":              "不在任务栏右边显示",
		"float.first.menu":       "我在这儿陪着你。快捷键被别的应用占用了，点任务栏右边的 Ducter 图标，选「小窗」可以收起我，再选一次我就回来。",
		"settings.folder.show":   "在文件资源管理器中显示",
		"task.open.finder":       "在文件资源管理器中显示",
		"file.reveal":            "在文件资源管理器中显示",
		"report.show":            "在文件资源管理器中查看",
		"notify.ask.body":        "窗口关着我也在工作。只在要你拿主意、或者有结果要你看的时候发。",
		"notify.denied.body":     "在 Windows 的「设置 › 系统 › 通知」里打开 Ducter。",
		"settings.sound.note":    "跟着电脑的音量；减少动态效果时不出声。",
		"setfind.syn.menubar":    "任务栏、托盘、图标、小点",
		"menu.hide":              "隐藏 Ducter",
		"connect.err.notducter":  "%s 上没有 Ducter 在回应。",
		"settings.lede.look":     "这个窗口的外观、语言和声音。只影响这台电脑。",
		"partner.notify.on.note": "发到这台电脑和你连上的手机上。",
	},
	EN: {
		"settings.menubar":       "Show beside the clock",
		"tray.hide":              "Don't Show Beside the Clock",
		"float.first.menu":       "I'll stay right here. Another app holds my shortcut, so click Ducter's icon beside the clock and choose Mini window to put me away, and again to bring me back.",
		"settings.folder.show":   "Show in File Explorer",
		"task.open.finder":       "Show in File Explorer",
		"file.reveal":            "Show in File Explorer",
		"report.show":            "Show in File Explorer",
		"notify.ask.body":        "I keep working with the window closed. I'll only send one when you need to decide something or check a result.",
		"notify.denied.body":     "Turn Ducter on in Windows' Settings › System › Notifications.",
		"settings.sound.note":    "Follows the PC's volume, and stays silent with Reduce motion.",
		"setfind.syn.menubar":    "taskbar, tray, icon, dot",
		"settings.lede.look":     "How this window looks, which language it speaks, and whether it makes a sound. This PC only.",
		"partner.notify.on.note": "Sent to this PC and the phones you connected.",
	},
}

// aMac are the families of strings that are about a Mac on any computer: the
// Mac that carries iMessage, the Mac a task uses. They keep "this Mac".
var aMac = []string{"imessage.", "chats.im.", "web.", "computeruse.", "phoneuse.", "ability.", "library.contacts.", "lend.", "device.what.", "devup."}

var pcSays = strings.NewReplacer("这台 Mac", "这台电脑", "this Mac", "this PC", "This Mac", "This PC",
	"Pick it in Finder", "Pick it in File Explorer", "Pick in Finder", "Pick in File Explorer",
	"用访达选", "用文件资源管理器选", "Show in Finder", "Show in File Explorer")

// pcSay is one string as a PC says it.
func pcSay(l Lang, key, s string) string {
	if w := pcWords[l][key]; w != "" {
		return w
	}
	if aboutAMac(key) {
		return keys.Words(s)
	}
	return keys.Words(pcSays.Replace(s))
}

var (
	pcMu     sync.Mutex
	pcTables = map[Lang]Table{}
)

func aboutAMac(key string) bool {
	for _, f := range aMac {
		if strings.HasPrefix(key, f) {
			return true
		}
	}
	return false
}

// tableFor is the language's table in this computer's words.
func tableFor(l Lang) Table {
	t := tables[string(l)]
	if !OnPC {
		return t
	}
	pcMu.Lock()
	defer pcMu.Unlock()
	if p := pcTables[l]; p != nil {
		return p
	}
	p := make(Table, len(t))
	for k, v := range t {
		p[k] = pcSay(l, k, v)
	}
	pcTables[l] = p
	return p
}
