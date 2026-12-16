package main

import (
	"crypto/rand"
	"os"
	"path/filepath"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/lib/pq"
)

func TestSeedRebuildsWordBuilderAfterImport(t *testing.T) {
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
	if _, err := db.Exec("SET search_path = " + schema + `, pg_catalog;
		CREATE FUNCTION repair_course_word_spellings() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
		CREATE TABLE item_relations (id bigint PRIMARY KEY, from_id bigint, to_id bigint);
		CREATE MATERIALIZED VIEW kanji_adjacency_map AS
			SELECT from_id AS word_id, to_id AS kanji_id FROM item_relations;
		CREATE UNIQUE INDEX map_unique ON kanji_adjacency_map (word_id, kanji_id);
	`); err != nil {
		t.Fatal(err)
	}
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
