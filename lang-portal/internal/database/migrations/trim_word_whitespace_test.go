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
	if _, err := tx.Exec(`INSERT INTO words VALUES
		(1, E'利\n かない', E'① a (踏み出\n す)\n ② b'),
		(2, '立体  の 体積', 'already normalized'),
		(3, '設定 ', 'unchanged'),
		(4, '[コップが～]　割れます', 'unchanged')`); err != nil {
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
	want := map[int][2]string{
		1: {"利かない", "① a (踏み出す)\n② b"},
		2: {"立体の体積", "already normalized"},
		3: {"設定", "unchanged"},
		4: {"[コップが～]　割れます", "unchanged"},
	}
	for id, expected := range want {
		var kanji, english string
		if err := tx.QueryRow(`SELECT kanji, english FROM words WHERE id=$1`, id).Scan(&kanji, &english); err != nil {
			t.Fatal(err)
		}
		if kanji != expected[0] || english != expected[1] {
			t.Errorf("row %d normalized to (%q, %q), want (%q, %q)", id, kanji, english, expected[0], expected[1])
		}
	}
}
