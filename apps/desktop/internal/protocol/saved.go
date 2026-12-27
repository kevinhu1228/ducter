package protocol

// 密码和银行卡 / Passwords & cards (Autofill in code) (D191): the mirror of packages/protocol/src/saved.ts.
// A secret goes to the home once, in SavedPut; what comes back never holds
// one: a sign-in's site and user name, a card's last four, a private
// detail only as kept.

import "strings"

// SavedView is one saved sign-in or card.
type SavedView struct {
	ID       string   `json:"id"`
	Handle   string   `json:"handle"`
	Kind     string   `json:"kind"` // signin | card
	Label    string   `json:"label"`
	Site     string   `json:"site,omitempty"`
	Username string   `json:"username,omitempty"`
	Brand    string   `json:"brand,omitempty"`
	Last4    string   `json:"last4,omitempty"`
	Exp      string   `json:"exp,omitempty"`
	Name     string   `json:"name,omitempty"`
	AddedAt  string   `json:"addedAt"`
	UsedAt   string   `json:"usedAt,omitempty"`
	OKSites  []string `json:"okSites,omitempty"`
	// In is "onepassword" for a sign-in that stays there (D1156): Ducter
	// keeps only where it is.
	In string `json:"in,omitempty"`
	// Sites is every website a 1Password item names; it fills only there (#895).
	Sites []string `json:"sites,omitempty"`
}

// OnePasswordView is 从 1Password 用 / Use from 1Password (D1156): never
// the token.
type OnePasswordView struct {
	On       bool     `json:"on"`
	Op       bool     `json:"op"`                 // 1Password's op command is on the home
	OpPath   string   `json:"opPath,omitempty"`   // the op it runs
	FoundOp  string   `json:"foundOp,omitempty"`  // moved_op: another one, run only once the person says so
	UnsafeOp string   `json:"unsafeOp,omitempty"` // one is there, but another account can change it: never run
	Check    *OpCheck `json:"check,omitempty"`    // how the last check went
	Install  string   `json:"install,omitempty"`  // the one line that installs it there
	Page     string   `json:"page"`
	Vaults   []string `json:"vaults,omitempty"`
	Count    int      `json:"count,omitempty"`
	NoSite   int      `json:"noSite,omitempty"`
	LookedAt string   `json:"lookedAt,omitempty"`
	Problem  string   `json:"problem,omitempty"` // not_installed | unsafe_op | old | moved_op | token | unreachable | slow | limit | failed
}

// OpCheck is how far the last check got, and the same as text that is safe
// to paste in public (built by the home: versions, counts, the kind of error).
type OpCheck struct {
	OK      bool   `json:"ok"`
	Stopped string `json:"stopped,omitempty"` // op | version | vaults | signins
	Version string `json:"version,omitempty"`
	Report  string `json:"report"`
}

// SavedOnePassword connects it (the token goes once, in this frame only),
// looks again, says to use the op found at Path, or removes it.
type SavedOnePassword struct {
	T     string `json:"t"`  // saved_onepassword
	Do    string `json:"do"` // connect | look | use | remove
	Token string `json:"token,omitempty"`
	Path  string `json:"path,omitempty"`
}

// DetailView is one of 你的资料 / Your details: a read field with its
// value, a fill field only as kept (and a hint of its last characters).
type DetailView struct {
	Key     string   `json:"key"`
	Handle  string   `json:"handle"`
	Kept    bool     `json:"kept"`
	Value   string   `json:"value,omitempty"`
	Hint    string   `json:"hint,omitempty"`
	OKSites []string `json:"okSites,omitempty"`
}

// SavedUse is one line of 用在了哪儿 / Where it was used.
type SavedUse struct {
	At     string `json:"at"`
	Handle string `json:"handle"`
	Label  string `json:"label"`
	Site   string `json:"site"`
	What   string `json:"what"` // filled | approved | ok | declined
	TaskID string `json:"taskId,omitempty"`
	Task   string `json:"task,omitempty"`
	Amount string `json:"amount,omitempty"`
	Once   bool   `json:"once,omitempty"` // D233: a key given just this once
}

// PayAsk is a 付款 / Pay card (D191): merchant, amount, card; the security
// code goes with the Go.
type PayAsk struct {
	Site      string    `json:"site"`
	Frame     string    `json:"frame,omitempty"` // D1186: the card form is another site's, in a frame on that page
	Amount    string    `json:"amount"`
	Currency  string    `json:"currency"`
	What      string    `json:"what,omitempty"`
	Handle    string    `json:"handle"`
	Card      string    `json:"card"`
	Last4     string    `json:"last4"`
	NeedsCvc  bool      `json:"needsCvc"`
	FirstHere bool      `json:"firstHere"`
	App       *SavedApp `json:"app,omitempty"` // D1191: paid in this app on a phone
}

// CheckoutAsk (D436): 去付款 / Go to checkout. The errand stopped at the
// checkout; the site is the page's host, read by code. Go is 付好了 / I've
// paid (the person paid in the live view themselves); Hold is 先不买 / Not
// now. No default, ever.
type CheckoutAsk struct {
	Site     string     `json:"site"`
	URL      string     `json:"url"`
	What     string     `json:"what"`
	Total    string     `json:"total,omitempty"`
	Currency string     `json:"currency,omitempty"`
	Items    []string   `json:"items,omitempty"`
	Media    []MediaRef `json:"media,omitempty"`
}

// FillAsk is the first use of a saved sign-in or private detail on a site.
type FillAsk struct {
	Site   string    `json:"site"`
	Page   string    `json:"page,omitempty"` // D1186: that site's form is in a frame on this page
	Handle string    `json:"handle"`
	Label  string    `json:"label"`
	Kind   string    `json:"kind"`             // signin | detail
	NoUser bool      `json:"noUser,omitempty"` // D1156: its user name isn't shown
	App    *SavedApp `json:"app,omitempty"`    // D1191: filled in this app on a phone
}

// SavedReq asks for the Autofill list (T "saved").
type SavedReq struct {
	T string `json:"t"`
}

// SavedPut adds or changes one thing (the only frame with a secret).
type SavedPut struct {
	T    string     `json:"t"` // saved_put
	Item SavedInput `json:"item"`
}

// SavedInput is a sign-in, a card, the details, or (D840) a proxy's
// password. Empty secret fields on an edit keep what is saved.
type SavedInput struct {
	Kind     string            `json:"kind"` // signin | card | detail | key | proxy
	ID       string            `json:"id,omitempty"`
	Site     string            `json:"site,omitempty"`
	Username string            `json:"username,omitempty"`
	Password string            `json:"password,omitempty"`
	Name     string            `json:"name,omitempty"`
	Number   string            `json:"number,omitempty"`
	ExpMonth int               `json:"expMonth,omitempty"`
	ExpYear  int               `json:"expYear,omitempty"`
	Values   map[string]string `json:"values,omitempty"`
	// D859: a sign-in's or card's own name. nil keeps it; a
	// pointer to "" clears it, and the list shows its site or its network
	// and last four again.
	Label *string `json:"label,omitempty"`
	// D840: a proxy's address ("http://me@proxy.example.com:8080"; never
	// the password in it). The address is what its password is kept under.
	Address string `json:"address,omitempty"`
}

// SavedRemove deletes one (an id, or a detail's key).
type SavedRemove struct {
	T  string `json:"t"` // saved_remove
	ID string `json:"id"`
}

// DecidePay is Go on a pay card, with the card's security code.
type DecidePay struct {
	T          string `json:"t"` // "decide"
	DecisionID string `json:"decisionId"`
	Option     string `json:"option"` // go
	Cvc        string `json:"cvc,omitempty"`
}

// KeyView is one of 密钥 / Keys (D233): never the value; Hint is a known
// head then ••••••, or empty (the client says it is kept).
type KeyView struct {
	ID      string `json:"id"`
	Kind    string `json:"kind"` // key
	Handle  string `json:"handle"`
	Env     string `json:"env"`
	Name    string `json:"name"`
	Hint    string `json:"hint,omitempty"`
	AddedAt string `json:"addedAt"`
	UsedAt  string `json:"usedAt,omitempty"`
	// D539: a key Ducter keeps on a computer (kept_keys): where it was
	// copied from, and when.
	From string `json:"from,omitempty"`
	At   string `json:"at,omitempty"`
}

// ProxyView (D840) is a saved 出口的密码 / Exit password as clients see it:
// the proxy's address (never a password) and its user name. Chrome can't
// send a socks5 password, so only http and https appear here.
type ProxyView struct {
	ID       string `json:"id"`
	Kind     string `json:"kind"` // proxy
	Handle   string `json:"handle"`
	Address  string `json:"address"` // "http://me@proxy.example.com:8080"
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Username string `json:"username"`
	AddedAt  string `json:"addedAt"`
	UsedAt   string `json:"usedAt,omitempty"`
}

// KeyAsk is {task} 需要一个密钥 / {task} needs a key (D233).
type KeyAsk struct {
	Env   string `json:"env"`
	Name  string `json:"name"`
	Why   string `json:"why,omitempty"`
	File  string `json:"file"`
	Saved bool   `json:"saved,omitempty"`
}

// KeyInput adds or changes one key (saved_put; the value goes once).
type KeyInput struct {
	Kind  string `json:"kind"` // key
	ID    string `json:"id,omitempty"`
	Name  string `json:"name"`
	Env   string `json:"env"`
	Value string `json:"value,omitempty"`
}

// KeyPut is saved_put with a key.
type KeyPut struct {
	T    string   `json:"t"` // saved_put
	Item KeyInput `json:"item"`
}

// DecideKey is 保存，继续 / Save and continue on a key card: the key goes
// with this Go only (kept in Autofill unless Once).
type DecideKey struct {
	T          string `json:"t"` // "decide"
	DecisionID string `json:"decisionId"`
	Option     string `json:"option"` // go
	Key        string `json:"key"`
	Once       bool   `json:"once,omitempty"`
}

// SavedAskKeys is 让任务向我要密钥 / Let tasks ask me for keys.
type SavedAskKeys struct {
	T  string `json:"t"` // saved_ask_keys
	On bool   `json:"on"`
}

// DetailFill reports whether a detail is fill-only (the partner and its
// tasks can't read it), as packages/protocol/src/saved.ts DETAIL_CLASS.
var DetailFill = map[string]bool{
	"address": true, "birthday": true, "passport_number": true, "passport_expiry": true, "known_traveler": true, "loyalty": true,
}

// DetailOrder is the details form, in the order a booking asks for them.
var DetailOrder = []string{"name", "email", "phone", "birthday", "address", "passport_number", "passport_country", "passport_expiry", "known_traveler", "loyalty", "seat", "meal"}

// KeyComputer is one computer in a copy (D539): its device id ("local" =
// the home) and the name the person knows it by.
type KeyComputer struct {
	Device string `json:"device"`
	Name   string `json:"name"`
}

// CopyKeyAsk is the 复制密钥 / Copy a key card (D539): set only by
// Ducter's code, never by a task's report.
type CopyKeyAsk struct {
	Env     string        `json:"env"`
	Name    string        `json:"name"`
	From    KeyComputer   `json:"from"`
	To      []KeyComputer `json:"to"`
	Source  string        `json:"source"` // shell | ducter
	Why     string        `json:"why,omitempty"`
	TaskIDs []string      `json:"taskIds,omitempty"`
}

// KeyCopyFailed is one computer a copy couldn't reach, and why
// (offline | old | gone | failed).
type KeyCopyFailed struct {
	Name string `json:"name"`
	Why  string `json:"why"`
}

// KeyCopy is the key_copy event (D539): names only, never a value.
type KeyCopy struct {
	DecisionID string          `json:"decisionId,omitempty"`
	Env        string          `json:"env"`
	Name       string          `json:"name"`
	From       string          `json:"from"`
	To         []string        `json:"to"`
	Failed     []KeyCopyFailed `json:"failed,omitempty"`
	Removed    string          `json:"removed,omitempty"`
	By         string          `json:"by"`
}

// KeptKeysReq asks a computer for the keys Ducter keeps there (D539).
type KeptKeysReq struct {
	T      string `json:"t"` // kept_keys
	Device string `json:"device"`
}

// KeptKeyRemove forgets one there.
type KeptKeyRemove struct {
	T      string `json:"t"` // kept_key_remove
	Device string `json:"device"`
	Env    string `json:"env"`
}

// brandName is a card network's name, as protocol/src/saved.ts's BRAND_NAME.
var brandName = map[string]string{"visa": "Visa", "mastercard": "Mastercard", "amex": "Amex", "unionpay": "UnionPay", "jcb": "JCB", "discover": "Discover", "card": "Card"}

// CardLabel is what a card goes by with no name of its own ("Visa ••4242"), as saved.ts's cardLabel.
func CardLabel(brand, last4 string) string {
	n, ok := brandName[brand]
	if !ok {
		n = "Card"
	}
	return n + " ••" + last4
}

// CardBrand is a card's network from its first digits, as saved.ts's cardBrand.
func CardBrand(num string) string {
	var d []byte
	for i := 0; i < len(num); i++ {
		if num[i] >= '0' && num[i] <= '9' {
			d = append(d, num[i])
		}
	}
	s := string(d)
	has := func(ps ...string) bool {
		for _, p := range ps {
			if strings.HasPrefix(s, p) {
				return true
			}
		}
		return false
	}
	switch {
	case has("4"):
		return "visa"
	case has("51", "52", "53", "54", "55", "22", "23", "24", "25", "26", "27"):
		return "mastercard"
	case has("34", "37"):
		return "amex"
	case has("62"):
		return "unionpay"
	case has("35"):
		return "jcb"
	case has("6011", "65", "644", "645", "646", "647", "648", "649"):
		return "discover"
	}
	return "card"
}

// SavedApp is the app on a phone that gets what was saved, as Android names
// it (D1191). Known is nil when the sign-in's website couldn't be asked.
type SavedApp struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Phone string `json:"phone,omitempty"`
	Web   bool   `json:"web,omitempty"`
	Of    string `json:"of,omitempty"`
	Known *bool  `json:"known,omitempty"`
}
