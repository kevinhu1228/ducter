//go:build !darwin

package views

import "testing"

func runTests(m *testing.M) int { return m.Run() }
