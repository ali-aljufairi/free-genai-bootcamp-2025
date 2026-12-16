package main

import (
	"crypto/rand"
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/lib/pq"
)

func seedDatabase(t *testing.T) *sql.DB {
	t.Helper()
	fixture := testdb.Open(t, "")
	db, err := fixture.DB()
	if err != nil {
		t.Fatal(err)
	}
	schema := pq.QuoteIdentifier("seed_" + rand.Text())
	if _, err := db.Exec("CREATE SCHEMA " + schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := db.Exec("DROP SCHEMA " + schema + " CASCADE"); err != nil {
			t.Error(err)
		}
	})
	if _, err := db.Exec("SET search_path = " + schema + `, pg_catalog, public;
		CREATE TABLE item_relations (id bigint PRIMARY KEY, from_id bigint, to_id bigint);
		CREATE MATERIALIZED VIEW kanji_adjacency_map AS
			SELECT from_id AS word_id, to_id AS kanji_id FROM item_relations;
		CREATE UNIQUE INDEX map_unique ON kanji_adjacency_map (word_id, kanji_id);
	`); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestSeedRebuildsWordBuilderAfterImport(t *testing.T) {
	db := seedDatabase(t)
	dir := t.TempDir()
	task := seedTask{name: "item_relations", tableName: "item_relations", fileName: "item_relations.ndjson", insertSQL: insertSQL("item_relations"), required: true}
	records := `{"id":1,"from_id":1,"to_id":2}
{"id":2,"from_id":1,"to_id":3}`
	if err := os.WriteFile(filepath.Join(dir, task.fileName), []byte(records), 0600); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := seedBundle(t.Context(), db, dir, 1, []seedTask{task}); err != nil {
			t.Fatal(err)
		}
		var count int
		if err := db.QueryRow("SELECT count(*) FROM kanji_adjacency_map WHERE word_id = 1").Scan(&count); err != nil {
			t.Fatal(err)
		}
		if count != 2 {
			t.Fatalf("expected two kanji linked to word 1, got %d", count)
		}
	}
}

func TestN5StarterAfterPartialAndRepeatedImports(t *testing.T) {
	db := seedDatabase(t)
	exec := func(sql string) {
		t.Helper()
		if _, err := db.Exec(sql); err != nil {
			t.Fatal(err)
		}
	}
	exec(`
		CREATE EXTENSION IF NOT EXISTS ltree WITH SCHEMA public;
		CREATE TABLE courses (id serial PRIMARY KEY, name text, description text, level text, total_words int, version int);
		CREATE TABLE units (id serial PRIMARY KEY, course_id int, path ltree, title text, total_words int);
		CREATE TABLE unit_items (unit_id int, item_type text, item_id int, position int, PRIMARY KEY(unit_id, item_type, item_id));
		CREATE TABLE words (id int PRIMARY KEY, jlpt int, kanji text, kana text, english text);
		INSERT INTO courses(id, name, level) VALUES (1, 'Existing', '4');
		INSERT INTO units(id, course_id, path) VALUES (1, 1, '1');
	`)
	migration, err := os.ReadFile("../../internal/database/migrations/00043_n5_starter.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(migration), "-- +goose Down")
	exec(up)
	exec(`
		INSERT INTO words VALUES
			(11,5,'猫','ねこ','cat, feline'), (12,5,'猫','ねこ','cat'), (13,5,'雨','あめ','rain'),
			(14,5,'池','いけ','pond'), (15,4,'花','はな','flower'), (16,5,'花','はな','nose');
		SELECT seed_n5_starter();
	`)
	var count int
	if err := db.QueryRow("SELECT count(*) FROM courses").Scan(&count); err != nil || count != 1 {
		t.Fatalf("unexpected courses before four valid words: %d (%v)", count, err)
	}
	dir := t.TempDir()
	task := seedTask{name: "unit_items", tableName: "unit_items", fileName: "unit_items.ndjson", required: true, insertSQL: unitItemsInsertSQL()}
	if err := os.WriteFile(filepath.Join(dir, task.fileName), nil, 0600); err != nil {
		t.Fatal(err)
	}
	exec("INSERT INTO words VALUES (17,5,'花','はな','flower')")
	for range 2 {
		if err := seedBundle(t.Context(), db, dir, 1, []seedTask{task}); err != nil {
			t.Fatal(err)
		}
		if err := db.QueryRow("SELECT count(*) FROM unit_items").Scan(&count); err != nil || count != 4 {
			t.Fatalf("expected four distinct words after import: %d (%v)", count, err)
		}
	}
	exec("INSERT INTO words VALUES (18,5,'鳥','とり','bird'); SELECT seed_n5_starter()")
	var valid bool
	if err := db.QueryRow(`
		SELECT (SELECT count(*) FROM courses) = 2 AND (SELECT count(*) FROM units) = 2
			AND count(*) = 5 AND array_agg(i.item_id ORDER BY i.position) = ARRAY[13,14,17,11,18]
		FROM courses c JOIN units u ON u.course_id = c.id JOIN unit_items i ON i.unit_id = u.id
		WHERE c.name = 'Sorami Starter' AND c.level = '5' AND c.total_words = 5 AND u.total_words = 5
	`).Scan(&valid); err != nil || !valid {
		t.Fatalf("incorrect N5 course or duplicate items (%v)", err)
	}
}
