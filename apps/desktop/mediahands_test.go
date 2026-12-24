package main

import (
	"testing"

	"github.com/egoist/mygo/transfer"
)

// D1124: a copied picture is taken in whichever kind the app gave it.
func TestPastedPictureKinds(t *testing.T) {
	for _, tc := range []struct {
		offered []transfer.Format
		want    string
	}{
		{[]transfer.Format{transfer.PNG}, "Pasted.png"},
		{[]transfer.Format{"image/jpeg"}, "Pasted.jpg"},
		{[]transfer.Format{"image/gif", transfer.PNG}, "Pasted.gif"},
		{[]transfer.Format{"image/heic", "image/jpeg"}, "Pasted.jpg"},
		{[]transfer.Format{transfer.Text}, ""},
	} {
		_, name, ok := pastedPicture(func(f transfer.Format) ([]byte, error) {
			for _, o := range tc.offered {
				if o == f {
					return []byte("x"), nil
				}
			}
			return nil, transfer.ErrFormat
		})
		if name != tc.want || ok != (tc.want != "") {
			t.Errorf("%v: %q %v, want %q", tc.offered, name, ok, tc.want)
		}
	}
}
