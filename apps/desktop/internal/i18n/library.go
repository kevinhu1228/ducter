package i18n

// D847 (D835, research/271 §4.4): Settings › 账号 / Accounts' three source
// tiles — 通讯录 / Contacts, 笔记 / Notes, 文件夹 / Folders. The web
// (apps/web/src/i18n.ts) uses the same keys for the same words.

var zhLibrary = Table{
	"library.sec":     "通讯录、笔记和文件夹",
	"library.lede":    "这些都在你这边，只读；要写回去的，都等你点头。",
	"library.loading": "正在看…",
	// Contacts
	"library.contacts":           "通讯录",
	"library.contacts.none":      "还没接上",
	"library.contacts.via":       "通过你的连接读",
	"library.contacts.mac":       "这台 Mac 上的通讯录",
	"library.contacts.how":       "在下面的账号里加一个 Google 通讯录，或之后让 Mac 上的 Ducter 读通讯录。",
	"library.contacts.refreshed": "%s 读过",
	"library.contacts.refresh":   "重新读一遍",
	"library.contacts.count":     "%d 张卡片",
	"library.contacts.count.one": "%d 张卡片",
	"library.contacts.reads":     "名字、地址、电话和备注",
	"library.contacts.asks":      "改联系人",
	// Notes
	"library.notes":             "笔记",
	"library.notes.count":       "%d 篇笔记",
	"library.notes.count.one":   "%d 篇笔记",
	"library.notes.reads":       "按词找到；读一段，有上限",
	"library.notes.asks":        "你的笔记",
	"library.notes.never.label": "不会改",
	"library.notes.add":         "加一个文件夹…",
	"library.notes.add.help":    "比如 ~/Notes 或一个 Obsidian 库。",
	"library.notes.foot":        "日期、到期、金额会进到我注意的事里",
	// Folders
	"library.folders":           "文件夹",
	"library.folders.count":     "%d 个文件",
	"library.folders.count.one": "%d 个文件",
	"library.folders.reads":     "按名字和内容找到",
	"library.folders.asks":      "发附件",
	"library.folders.add":       "允许一个文件夹…",
	"library.folders.add.help":  "比如 ~/Documents 或 ~/合同。",
	"library.folders.foot":      "发附件是卡片：你点头才发",
	// Shared
	"library.roots.none": "还没加。加上后我就能找到里面的。",
	"library.add.path":   "文件夹路径",
	"library.add":        "加上",
	"library.cancel":     "取消",
	"library.remove":     "移除",
	"library.remove.ask": "不再读「%s」？文件一个都不动。",
	"library.missing":    "这个文件夹不在了",
}

var enLibrary = Table{
	"library.sec":     "Contacts, notes and folders",
	"library.lede":    "These stay on your side, read-only; anything that writes back waits for your Go.",
	"library.loading": "Looking…",
	// Contacts
	"library.contacts":           "Contacts",
	"library.contacts.none":      "Not connected yet",
	"library.contacts.via":       "Read through your connection",
	"library.contacts.mac":       "Contacts on this Mac",
	"library.contacts.how":       "Add a Google Contacts account below, or have Ducter on the Mac read Contacts later.",
	"library.contacts.refreshed": "Read %s",
	"library.contacts.refresh":   "Read again",
	"library.contacts.count":     "%d cards",
	"library.contacts.count.one": "%d card",
	"library.contacts.reads":     "Names, addresses, phones and notes",
	"library.contacts.asks":      "Changing a contact",
	// Notes
	"library.notes":             "Notes",
	"library.notes.count":       "%d notes",
	"library.notes.count.one":   "%d note",
	"library.notes.reads":       "Found by words; reads a part, capped",
	"library.notes.asks":        "Your notes",
	"library.notes.never.label": "Never changes",
	"library.notes.add":         "Add a folder…",
	"library.notes.add.help":    "Like ~/Notes or an Obsidian vault.",
	"library.notes.foot":        "Their dates, expiries and amounts join what I watch for you",
	// Folders
	"library.folders":           "Folders",
	"library.folders.count":     "%d files",
	"library.folders.count.one": "%d file",
	"library.folders.reads":     "Found by name and words",
	"library.folders.asks":      "Attaching a file",
	"library.folders.add":       "Allow a folder…",
	"library.folders.add.help":  "Like ~/Documents or ~/contracts.",
	"library.folders.foot":      "An attachment is a card: it goes only on your Go",
	// Shared
	"library.roots.none": "None yet. Add one and I can find what's inside.",
	"library.add.path":   "Folder path",
	"library.add":        "Add",
	"library.cancel":     "Cancel",
	"library.remove":     "Remove",
	"library.remove.ask": "Stop reading \"%s\"? Not one file changes.",
	"library.missing":    "This folder is missing",
}

func init() {
	for k, v := range zhLibrary {
		zh[k] = v
	}
	for k, v := range enLibrary {
		en[k] = v
	}
}
