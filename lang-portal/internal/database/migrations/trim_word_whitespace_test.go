package migrations

import (
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	_ "github.com/lib/pq"
)

func TestTrimWordWhitespaceMigration(t *testing.T) {
	dsn := os.Getenv("SORAMI_TEST_DSN")
	if dsn == "" {
		t.Skip("set SORAMI_TEST_DSN to a disposable PostgreSQL database")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	tx, err := db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`CREATE TEMP TABLE words (id integer PRIMARY KEY, kanji text, english text)`); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(`INSERT INTO words VALUES (1, E'  日\t本  語 ', E'  Japanese   language  '), (2, '語', 'language')`); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join("00053_trim_word_whitespace.sql")
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(data), "-- +goose Down")
	if _, err := tx.Exec(up); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(up); err != nil {
		t.Fatalf("second application was not idempotent: %v", err)
	}
	var kanji, english string
	if err := tx.QueryRow(`SELECT kanji, english FROM words WHERE id=1`).Scan(&kanji, &english); err != nil {
		t.Fatal(err)
	}
	if kanji != "日 本 語" || english != "Japanese language" {
		t.Fatalf("normalized to (%q, %q)", kanji, english)
	}
	var unchanged int
	if err := tx.QueryRow(`SELECT count(*) FROM words WHERE id=2 AND kanji='語' AND english='language'`).Scan(&unchanged); err != nil {
		t.Fatal(err)
	}
	if unchanged != 1 {
		t.Fatalf("already-normalized row changed or disappeared")
	}
}
