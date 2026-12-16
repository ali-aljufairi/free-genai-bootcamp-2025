package word_builder

import (
	"database/sql"
	"testing"

	"lang-portal/internal/testdb"
)

func setupTestDB(t *testing.T) *sql.DB {
	t.Helper()
	fixture := testdb.Open(t, `
		CREATE TEMP TABLE words (id BIGSERIAL PRIMARY KEY, kanji TEXT, kana TEXT, english TEXT, jlpt INT);
		CREATE TEMP TABLE item_relations (from_id BIGINT, from_type TEXT, rel_type TEXT, to_id BIGINT, to_type TEXT);
		INSERT INTO words(kanji,kana,english,jlpt) VALUES
			('意思','いし','intention',4),('会社','かいしゃ','company',4),('社会','しゃかい','society',4),
			('運転','うんてん','driving',4),('映画館','えいがかん','cinema',4);
		INSERT INTO item_relations(from_id,from_type,rel_type,to_id,to_type)
			SELECT word_id,'word','USES_KANJI',kanji_id,'kanji' FROM
			(VALUES (1,53),(1,1089),(2,269),(2,1178),(3,269),(3,1178),
			        (4,125),(4,2004),(5,133),(5,260),(5,1833)) pairs(word_id,kanji_id);
	`)
	db, err := fixture.DB()
	if err != nil {
		t.Fatal(err)
	}
	return db
}

func TestWordCacheScope(t *testing.T) {
	key := wordCacheKey([]int64{53, 1089}, 4)
	if key == "word_builder:compounds:n4:[53 1089]" {
		t.Fatal("must not reuse boards with uncurated readings")
	}
	if key != wordCacheKey([]int64{1089, 53}, 4) || key == wordCacheKey([]int64{53, 1089}, 1) ||
		key == wordCacheKey([]int64{53, 133}, 4) {
		t.Fatal("word cache keys should depend on kanji and JLPT level, irrespective of order")
	}
}

func TestWordBuilderUsesN5StudentReading(t *testing.T) {
	db := setupTestDB(t)
	if _, err := db.Exec(`
		INSERT INTO words(id,kanji,kana,english,jlpt) VALUES
			(11,'学生','がくしょう','student',5),
			(12,'学生','がくしょう','student',4),
			(13,'学生','がくそう','student',5);
		INSERT INTO item_relations
			SELECT id,'word','USES_KANJI',component,'kanji'
			FROM words CROSS JOIN (VALUES (338),(1528)) ids(component) WHERE id >= 11;
	`); err != nil {
		t.Fatal(err)
	}
	words, err := queryValidWords(t.Context(), db, []int64{338, 1528}, 5)
	if err != nil {
		t.Fatal(err)
	}
	want := map[int64]string{11: "がくせい", 12: "がくしょう", 13: "がくそう"}
	for _, word := range words {
		if want[word.WordID] != word.Kana || word.English != "student" {
			t.Fatalf("unexpected word %+v", word)
		}
		delete(want, word.WordID)
	}
	if len(want) > 0 {
		t.Fatalf("missing words %v", want)
	}
}

func TestComputeValidWords(t *testing.T) {
	db := setupTestDB(t)

	tests := []struct {
		name           string
		kanji          []KanjiData
		expectedMin    int
		expectedMax    int
		shouldHaveWord string
		shouldHaveAny  []string
	}{
		{
			name: "Kanji that form words - 意思 (intention)",
			kanji: []KanjiData{
				{ID: 53, Character: "意"},
				{ID: 1089, Character: "思"},
			},
			expectedMin:    1,
			expectedMax:    0,
			shouldHaveWord: "意思",
		},
		{
			name: "Kanji that form multiple words - 会 and 社",
			kanji: []KanjiData{
				{ID: 269, Character: "会"},
				{ID: 1178, Character: "社"},
			},
			expectedMin:   2,
			expectedMax:   0,
			shouldHaveAny: []string{"会社", "社会"},
		},
		{
			name: "Kanji that form words - 運転 (driving)",
			kanji: []KanjiData{
				{ID: 125, Character: "運"},
				{ID: 2004, Character: "転"},
			},
			expectedMin:    1,
			expectedMax:    0,
			shouldHaveWord: "運転",
		},
		{
			name:        "Empty kanji array",
			kanji:       []KanjiData{},
			expectedMin: 0,
			expectedMax: 0,
		},
		{
			name: "Single kanji",
			kanji: []KanjiData{
				{ID: 53, Character: "意"},
			},
			expectedMin: 0,
			expectedMax: 0,
		},
		{
			name: "Kanji that don't form words together",
			kanji: []KanjiData{
				{ID: 1331, Character: "少"},
				{ID: 547, Character: "牛"},
			},
			expectedMin: 0,
			expectedMax: 0,
		},
		{
			name: "Three kanji that form words",
			kanji: []KanjiData{
				{ID: 133, Character: "映"},
				{ID: 260, Character: "画"},
				{ID: 1833, Character: "館"},
			},
			expectedMin:    1,
			shouldHaveWord: "映画館",
			expectedMax:    0,
		},
		{
			name: "Kanji without JLPT field",
			kanji: []KanjiData{
				{ID: 53, Character: "意"},
				{ID: 1089, Character: "思"},
			},
			expectedMin: 0,
			expectedMax: 0,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result, err := computeValidWords(t.Context(), tt.kanji, db, 4)
			if err != nil {
				t.Fatalf("ComputeValidWords() error = %v", err)
			}

			if len(result) < tt.expectedMin {
				t.Errorf("ComputeValidWords() returned %d words, expected at least %d", len(result), tt.expectedMin)
			}

			if tt.expectedMax > 0 && len(result) > tt.expectedMax {
				t.Errorf("ComputeValidWords() returned %d words, expected at most %d", len(result), tt.expectedMax)
			}

			if tt.shouldHaveWord != "" {
				found := false
				for _, word := range result {
					if word.Kanji == tt.shouldHaveWord {
						found = true
						break
					}
				}
				if !found {
					t.Errorf("ComputeValidWords() should have returned word '%s' but didn't. Got: %v", tt.shouldHaveWord, result)
				}
			}

			if len(tt.shouldHaveAny) > 0 {
				found := false
				foundWords := make([]string, 0)
				for _, word := range result {
					for _, expected := range tt.shouldHaveAny {
						if word.Kanji == expected {
							found = true
							foundWords = append(foundWords, expected)
							break
						}
					}
				}
				if !found {
					t.Errorf("ComputeValidWords() should have returned at least one of %v but didn't. Got: %v", tt.shouldHaveAny, result)
				} else if len(foundWords) > 0 {
					t.Logf("Found expected words: %v", foundWords)
				}
			}

			for _, word := range result {
				if word.Kanji == "" {
					t.Errorf("ComputeValidWords() returned word with empty kanji: %+v", word)
				}
				if word.Kana == "" {
					t.Errorf("ComputeValidWords() returned word with empty kana: %+v", word)
				}
				if word.English == "" {
					t.Errorf("ComputeValidWords() returned word with empty english: %+v", word)
				}
				if word.WordID == 0 {
					t.Errorf("ComputeValidWords() returned word with zero word_id: %+v", word)
				}
				if len(word.KanjiIDs) == 0 {
					t.Errorf("ComputeValidWords() returned word with empty kanji_ids: %+v", word)
				}

				providedKanjiIDs := make(map[int64]bool)
				for _, k := range tt.kanji {
					providedKanjiIDs[k.ID] = true
				}
				for _, kid := range word.KanjiIDs {
					if !providedKanjiIDs[kid] {
						t.Errorf("ComputeValidWords() returned word '%s' with kanji_id %d that was not in provided set %v", word.Kanji, kid, providedKanjiIDs)
					}
				}
			}
		})
	}
}

func TestComputeValidWordsKanjiFiltering(t *testing.T) {
	db := setupTestDB(t)

	kanji := []KanjiData{
		{ID: 269, Character: "会"},
		{ID: 1178, Character: "社"},
	}

	result, err := computeValidWords(t.Context(), kanji, db, 4)
	if err != nil {
		t.Fatalf("ComputeValidWords() error = %v", err)
	}

	providedIDs := make(map[int64]bool)
	for _, k := range kanji {
		providedIDs[k.ID] = true
	}

	for _, word := range result {
		for _, kid := range word.KanjiIDs {
			if !providedIDs[kid] {
				t.Errorf("Word '%s' contains kanji_id %d which is not in provided set %v", word.Kanji, kid, providedIDs)
			}
		}
	}
}

func TestComputeValidWordsEmptyResult(t *testing.T) {
	db := setupTestDB(t)

	tests := []struct {
		name  string
		kanji []KanjiData
	}{
		{
			name:  "Empty array",
			kanji: []KanjiData{},
		},
		{
			name:  "Nil kanji (should be handled gracefully)",
			kanji: nil,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result, err := computeValidWords(t.Context(), tt.kanji, db, 4)
			if err != nil {
				t.Fatalf("ComputeValidWords() error = %v", err)
			}
			if len(result) != 0 {
				t.Errorf("ComputeValidWords() returned %d words, expected 0 for %s", len(result), tt.name)
			}
		})
	}
}

func TestWordBuilderRespectsAllComponentsAndLevel(t *testing.T) {
	db := setupTestDB(t)
	for _, tc := range []struct {
		ids   []int64
		level int
		want  int
	}{
		{[]int64{53}, 4, 0},
		{[]int64{53, 1089}, 1, 0},
		{[]int64{1089, 53, 53}, 3, 1},
		{[]int64{53, 1089}, 5, 1},
	} {
		words, err := queryValidWords(t.Context(), db, tc.ids, tc.level)
		if err != nil || len(words) != tc.want {
			t.Fatalf("query for %v at level %d returned %+v, %v", tc.ids, tc.level, words, err)
		}
	}
}

func TestKanjiBatchUsesStableOrderAndAvailableMeaning(t *testing.T) {
	db := testdb.Open(t, `
        CREATE TEMP TABLE kanji(id INT PRIMARY KEY, character TEXT, onyomi TEXT, kunyomi TEXT, meanings JSONB, detail TEXT, heisig_en TEXT);
        INSERT INTO kanji(id,character,meanings,detail,heisig_en) VALUES
            (7,'空','["sky","empty"]','ignored',NULL),
            (1,'川','[]','river,stream','ignored'),
            (3,'海',NULL,NULL,'sea,ocean'),(5,'天',NULL,NULL,NULL);
    `)
	rows, err := NewWordBuilderHandler(db).getKanjiDetails([]int64{7, 1, 3, 5, 7})
	if err != nil || len(rows) != 4 {
		t.Fatalf("unexpected batch: %+v, %v", rows, err)
	}
	for i, want := range []string{"river", "sea", "", "sky"} {
		got := rows[i].Meanings
		if got == nil || (want == "" && len(got) != 0) || (want != "" && (len(got) != 1 || got[0] != want)) {
			t.Fatalf("kanji %s got %v, wanted %q", rows[i].Character, got, want)
		}
	}
}
