package protocol

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

// D1153: the same cases as packages/protocol/test/auto-roster.test.ts.
func TestAutoRosterFixture(t *testing.T) {
	data, err := os.ReadFile("../../../../packages/protocol/fixtures/auto-roster.json")
	if err != nil {
		t.Fatal(err)
	}
	type page struct {
		Rows   []string `json:"rows"`
		Paused []string `json:"paused"`
		OnDuty int      `json:"onDuty"`
		Needs  int      `json:"needs"`
		Bad    int      `json:"bad"`
	}
	var f struct {
		Rows []struct {
			Name string    `json:"_"`
			Keep KeepSheet `json:"keep"`
			Want AutoRow   `json:"want"`
		} `json:"rows"`
		Pages []struct {
			Name  string      `json:"_"`
			Order []string    `json:"order"`
			Keeps []KeepSheet `json:"keeps"`
			Want  page        `json:"want"`
		} `json:"pages"`
	}
	if err := json.Unmarshal(data, &f); err != nil {
		t.Fatal(err)
	}
	if len(f.Rows) == 0 || len(f.Pages) == 0 {
		t.Fatal("no cases")
	}
	for _, c := range f.Rows {
		if got := AutoRowOf(&c.Keep); !reflect.DeepEqual(got, c.Want) {
			t.Errorf("%s: %+v, want %+v", c.Name, got, c.Want)
		}
	}
	ids := func(es []AutoEntry) []string {
		out := []string{}
		for _, e := range es {
			out = append(out, e.K.ID)
		}
		return out
	}
	for _, c := range f.Pages {
		r := AutoRosterOf(c.Keeps, c.Order)
		if got := (page{ids(r.Rows), ids(r.Paused), r.OnDuty, r.Needs, r.Bad}); !reflect.DeepEqual(got, c.Want) {
			t.Errorf("%s: %+v, want %+v", c.Name, got, c.Want)
		}
	}
}
