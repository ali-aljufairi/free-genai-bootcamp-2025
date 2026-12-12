package handlers

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/gofiber/fiber/v2"
	"lang-portal/internal/testdb"
)

func TestContentSearch(t *testing.T) {
	db := testdb.Open(t, `
        CREATE TEMP TABLE kanji (id INT PRIMARY KEY,character TEXT,meanings JSONB,heisig_en TEXT,frequency INT,jlpt INT);
        INSERT INTO kanji VALUES (17,'空','["sky","empty"]','air', 6,5),(18,'青','["blue"]',NULL,7,4);
        CREATE TEMP TABLE words (id INT PRIMARY KEY,kana TEXT,kanji TEXT,romaji TEXT,english TEXT,part_of_speech TEXT,jlpt INT,level INT,correct_count INT,audio_path TEXT);
        INSERT INTO words(id,kana,kanji,romaji,english,jlpt,level) VALUES
           (2,'そら','空','sora','Sky',5,1),(3,'あおぞら','青空','aozora','blue sky',4,1),(4,'ゆき','雪','yuki','snow',4,5);
        CREATE TEMP TABLE grammar_points(id INT PRIMARY KEY,key TEXT,base_form TEXT,level TEXT,structure TEXT);
        CREATE TEMP TABLE grammar_details(grammar_id INT PRIMARY KEY,meaning TEXT);
        INSERT INTO grammar_points VALUES (51,'blue-sky','です','N5','noun + です'),(52,'suggest','ましょう','N4','verb + ましょう');
        INSERT INTO grammar_details VALUES (52,'let us watch the sky');
    `)
	app := fiber.New()
	app.Get("/search", NewContentSearchHandler(db).SearchContent)
	fetch := func(query string, status int) UnifiedSearchResponse {
		t.Helper()
		resp, err := app.Test(httptest.NewRequest("GET", "/search?"+query, nil))
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != status {
			t.Fatalf("%q status %d want %d", query, resp.StatusCode, status)
		}
		var page UnifiedSearchResponse
		if status == 200 {
			if err := json.NewDecoder(resp.Body).Decode(&page); err != nil {
				t.Fatal(err)
			}
			if page.Results == nil {
				t.Fatal("missing results array")
			}
		}
		return page
	}
	for i, id := range []int{17, 3, 2, 51, 52} {
		page := fetch(fmt.Sprintf("q=Sky&limit=1&offset=%d", i), 200)
		if page.Total != 5 || page.HasMore != (i < 4) || len(page.Results) != 1 || page.Results[0].ID != id {
			t.Fatalf("page %d returned %+v", i, page)
		}
	}
	for _, tc := range []struct {
		term, kind, field string
		level, want       int
	}{
		{"empty", "kanji", "meaning", 5, 17}, {"air", "kanji", "heisig", 5, 17},
		{"空", "kanji", "character", 5, 17}, {"空", "word", "japanese", 5, 2},
		{"sora", "word", "romaji", 5, 2}, {"SKY", "word", "english", 4, 3},
		{"ましょう", "grammar", "base_form", 4, 52}, {"noun", "grammar", "structure", 5, 51},
		{"sky", "grammar", "key", 5, 51}, {"watch", "grammar", "meaning", 4, 52},
	} {
		query := fmt.Sprintf("q=%s&type=%s&jlpt=%d", url.QueryEscape(tc.term), tc.kind, tc.level)
		page := fetch(query, 200)
		if page.Total != 1 || page.HasMore || len(page.Results) != 1 || page.Results[0].Type != tc.kind || page.Results[0].ID != tc.want || page.Results[0].MatchedField != tc.field {
			t.Fatalf("%q returned %+v", query, page)
		}
	}
	page := fetch("q=sky&offset=1&limit=3", 200)
	if page.Total != 5 || len(page.Results) != 3 || !page.HasMore || page.Results[2].ID != 51 {
		t.Fatalf("bad page across subjects: %+v", page)
	}
	for _, query := range []string{"q=sky&offset=9", "q=%25", "q=_", "q=sky&jlpt=1"} {
		page := fetch(query, 200)
		if len(page.Results) != 0 || page.HasMore {
			t.Fatalf("expected no matches for %q, got %+v", query, page)
		}
	}
	fetch("q=sky&type=unknown", 400)
	fetch("q=+", 400)
	if err := db.Exec("DROP TABLE pg_temp.grammar_details").Error; err != nil {
		t.Fatal(err)
	}
	fetch("q=sky&type=grammar", 500)
}
