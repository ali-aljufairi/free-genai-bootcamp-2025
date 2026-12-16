package main

import (
	"crypto/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/lib/pq"
)

func TestSeedRepairsCurriculumAndRebuildsWordBuilder(t *testing.T) {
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
		CREATE TABLE jlpt_grammar_questions (
			id bigint PRIMARY KEY, question_id bigint, question_text text, question_html text,
			answers jsonb, correct_answer_index int
		);
		CREATE TABLE jlpt_reading_questions (LIKE jlpt_grammar_questions INCLUDING ALL);
		CREATE TABLE grammar_examples (id bigint PRIMARY KEY, grammar_id bigint, japanese text, english text);
		CREATE MATERIALIZED VIEW kanji_adjacency_map AS
			SELECT from_id AS word_id, to_id AS kanji_id FROM item_relations;
		CREATE UNIQUE INDEX map_unique ON kanji_adjacency_map (word_id, kanji_id);
	`); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	fixtures := map[string]string{
		"item_relations": `{"id":1,"from_id":1,"to_id":2}
{"id":2,"from_id":1,"to_id":3}`,
		"jlpt_grammar_questions": `{"id":71,"question_id":11199,"question_text":" 子供の頃、死については ＿ だに恐ろしかった。","answers":["考え","考えた","考えた","考える"],"correct_answer_index":3}
{"id":11199,"question_id":72,"question_text":" 子供の頃、死については ＿ だに恐ろしかった。","answers":["考え","考えた","考えた","考える"],"correct_answer_index":3}
{"id":73,"question_id":13263,"question_text":"Different question","answers":["好きなかったら","好きじゃなかったら","好きじゃないたら","好きじゃなかったら"],"correct_answer_index":3}
{"id":74,"question_id":14166,"question_text":" 電気をつけた。 ＿ 部屋はまだ暗い。","answers":["それに","それに","それでも","それじゃ"],"correct_answer_index":1}
{"id":75,"question_id":13884,"question_text":"  銀行は午前９時から午後３時 ＿ です。３時 ＿ 行かないと閉まってしまいますよ。","answers":["までに、まで","Already edited","までに、まで","まで、までに"],"correct_answer_index":3}`,
		"jlpt_reading_questions": `{"id":76,"question_id":82,"question_text":"タンさんは日本語がぜんぜんわからない。日本語能力試験に受けようと思っている。タンさんは何をしなければならないか。","question_html":"タンさんは日本語がぜんぜんわからない。日本語能力試験に受けようと思っている。タンさんは何をしなければならないか。","answers":["電話で日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。","電話で日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。","メールで日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。","メールで日本語総合コースに申し込んで、1週間内に6000円を振り込む。"],"correct_answer_index":2}`,
		"grammar_examples": `{"id":790,"grammar_id":96,"japanese":"どこまで行く？","english":"How far will you go? Until"}
{"id":791,"grammar_id":96,"japanese":"どこまで歩く？","english":"Unrelated fixture."}`,
	}
	var tasks []seedTask
	for name, records := range fixtures {
		file := name + ".ndjson"
		if err := os.WriteFile(filepath.Join(dir, file), []byte(records), 0600); err != nil {
			t.Fatal(err)
		}
		tasks = append(tasks, seedTask{name: name, tableName: name, fileName: file, insertSQL: insertSQL(name), required: true})
	}
	data, err := os.ReadFile("../../internal/database/migrations/00054_repair_quiz_choices_and_grammar_translation.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(data), "-- +goose Down")
	verifyRepairs := func() {
		t.Helper()
		var correct bool
		if err := db.QueryRow(`
			SELECT
				(SELECT answers = '["考え","考えた","考えて","考える"]' AND correct_answer_index = 3
				 FROM jlpt_grammar_questions WHERE id = 71)
			AND (SELECT count(*) = 4 FROM jlpt_grammar_questions
				 WHERE (id = 11199 AND answers->>2 = '考えた')
				    OR (id = 73 AND answers->>1 = '好きじゃなかったら')
				    OR (id = 74 AND answers->>1 = 'それに' AND correct_answer_index = 1)
				    OR (id = 75 AND answers->>1 = 'Already edited' AND answers->>2 = 'までに、まで'))
			AND (SELECT answers->>1 = 'メールで日本語能力試験対策コースに申し込んで、1週間内に7000円を振り込む。'
				    AND correct_answer_index = 2 AND question_text LIKE '%試験を受けよう%' AND question_html = question_text
				 FROM jlpt_reading_questions WHERE id = 76)
			AND (SELECT count(*) = 2 FROM grammar_examples WHERE
				 (id = 790 AND english = 'How far will you go?') OR (id = 791 AND english = 'Unrelated fixture.'))
		`).Scan(&correct); err != nil || !correct {
			t.Fatalf("guarded curriculum repairs: %v, %v", correct, err)
		}
	}

	for _, task := range tasks {
		if err := seedFile(t.Context(), db, dir, 1, task); err != nil {
			t.Fatal(err)
		}
	}
	for range 2 {
		if _, err := db.Exec(up); err != nil {
			t.Fatal(err)
		}
		verifyRepairs()
	}

	if _, err := db.Exec("TRUNCATE item_relations, jlpt_grammar_questions, jlpt_reading_questions, grammar_examples"); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := seedBundle(t.Context(), db, dir, 1, tasks); err != nil {
			t.Fatal(err)
		}
		verifyRepairs()
		var count int
		if err := db.QueryRow("SELECT count(*) FROM kanji_adjacency_map WHERE word_id = 1").Scan(&count); err != nil {
			t.Fatal(err)
		}
		if count != 2 {
			t.Fatalf("expected two kanji linked to word 1, got %d", count)
		}
	}
}
