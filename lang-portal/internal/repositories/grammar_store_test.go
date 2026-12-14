package repositories

import (
	"slices"
	"testing"
)

func TestGrammarLevelsIncludePrerequisites(t *testing.T) {
	for level, want := range map[int][]string{
		5: {"N5"},
		4: {"N5", "N4"},
		3: {"N5", "N4", "N3"},
		2: {"N5", "N4", "N3", "N2"},
		1: {"N5", "N4", "N3", "N2", "N1"},
		0: {"N5"},
		6: {"N5"},
	} {
		if got := grammarLevels(level); !slices.Equal(got, want) {
			t.Errorf("N%d: got %v, want %v", level, got, want)
		}
	}
}
