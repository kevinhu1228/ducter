package store

import (
	"reflect"
	"testing"
)

// A task this Mac doesn't hold is asked for its title, its state and the rest like any other: every method
// answers with nothing.
func TestATaskNotHereAnswersWithNothing(t *testing.T) {
	var none *Task
	v := reflect.ValueOf(none)
	for i := range v.NumMethod() {
		m := v.Method(i)
		in := make([]reflect.Value, m.Type().NumIn())
		for k := range in {
			in[k] = reflect.Zero(m.Type().In(k))
		}
		func() {
			defer func() {
				if r := recover(); r != nil {
					t.Errorf("%s: %v", v.Type().Method(i).Name, r)
				}
			}()
			m.Call(in)
		}()
	}
	if v.NumMethod() < 20 || none.Title() != "" {
		t.Error("methods missing, or a title for nobody")
	}
}
