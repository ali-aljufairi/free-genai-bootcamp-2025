package main

import (
	"bytes"
	"encoding/csv"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"

	"lang-portal/internal/handlers/trial"
)

func TestPrivateInvitations(t *testing.T) {
	path := filepath.Join(t.TempDir(), "invitations.csv")
	args := []string{"-count", "25", "-out", path}
	if err := run(args); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(path)
	if err != nil || info.Mode().Perm() != 0600 {
		t.Fatal("expected a private file")
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := csv.NewReader(bytes.NewReader(data)).ReadAll()
	if err != nil || len(rows) != 26 || !slices.Equal(rows[0], []string{"Invitation", "Trial code", "Redeem at"}) {
		t.Fatal("expected a header and 25 rows")
	}
	seen := make(map[string]bool)
	for i, row := range rows[1:] {
		digest, err := trial.CodeHash(row[1])
		if err != nil || seen[string(digest)] || row[0] != strconv.Itoa(i+1) || row[2] != "https://sorami.aljufairi.org/pricing#trial" {
			t.Fatalf("invalid invitation at position %d", i+1)
		}
		seen[string(digest)] = true
	}
	if run(args) == nil {
		t.Fatal("allowed an overwrite")
	}
	alias := filepath.Join(filepath.Dir(path), "alias.csv")
	if err := os.Symlink(path, alias); err != nil {
		t.Fatal(err)
	}
	if run([]string{"-count", "1", "-out", alias}) == nil {
		t.Fatal("followed output symlink")
	}
	after, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(data, after) {
		t.Fatal("modified an existing private file")
	}
}

func TestRejectsInvalidArguments(t *testing.T) {
	path := filepath.Join(t.TempDir(), "invitations.csv")
	for _, args := range [][]string{
		nil, {"-count", "1"}, {"-out", path},
		{"-count", "0", "-out", path}, {"-count", "-1", "-out", path},
		{"-count", "1", "-out", "relative.csv"},
		{"-count", "1", "-out", path, "sensitive-input"},
		{"-count", "sensitive-input", "-out", path},
	} {
		if err := run(args); err == nil || strings.Contains(err.Error(), "sensitive-input") {
			t.Fatal("expected a generic usage error")
		}
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatal("invalid request created output")
	}
}
