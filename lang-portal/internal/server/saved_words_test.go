package server

import (
	"bytes"
	"encoding/json"
	"net/url"
	"slices"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/golang-jwt/jwt/v5"
)

func TestSavedWordsRequiresClerkAndOneTerm(t *testing.T) {
	f := newAccessFixture(t)
	for _, token := range []string{"", "Bearer invalid", f.bearer(t, "user_one", jwt.MapClaims{"sts": "pending"})} {
		f.request(t, token, "GET", "/words/saved?q=sky", "", 401)
	}
	learner := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	for _, query := range []string{
		"", "?q=", "?q=+++", "?q=%E3%80%80", "?q=%FF", "?q=sky%00", "?q=sky%25", "?q=sky_",
		"?q=sky%5C", "?q=sky&user_id=22", "?q=sky&group_id=9", "?q=sky&q=cloud", "?q=" + strings.Repeat("a", 65),
	} {
		f.request(t, learner, "GET", "/words/saved"+query, "", 400)
	}
}

func TestSavedWordsAcrossAllPersonalGroups(t *testing.T) {
	db := testdb.Open(t, `
		CREATE TEMP TABLE users(id INT PRIMARY KEY, clerk_id TEXT UNIQUE);
		INSERT INTO users VALUES (11,'user_one'),(22,'user_two');
		CREATE TEMP TABLE groups(id INT PRIMARY KEY, user_id INT);
		INSERT INTO groups SELECT id,11 FROM generate_series(1,8) AS id;
		INSERT INTO groups VALUES (9,22),(10,NULL);
		CREATE TEMP TABLE vocabulary_library_equivalents(canonical_id INT, duplicate_id INT);
		CREATE TEMP TABLE words(id INT PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT,
			part_of_speech TEXT DEFAULT 'noun', jlpt INT DEFAULT 5, level INT, audio_path TEXT);
		INSERT INTO words(id,kana,kanji,romaji,english) VALUES
			(1,'そらいろ','空色','sorairo','sky blue'),(2,'あおぞら','青空','aozora','blue sky'),
			(3,'よぞら','夜空','yozora','night sky'),(4,'あきぞら','秋空','akizora','autumn sky'),
			(5,'ほしぞら','星空','hoshizora','starry sky'),(6,'そら','空','sora','sky'),
			(7,'くうこう','空港','kuukou','airport'),(8,'くうき','空気','kuuki','air'),
			(9,'たび','旅','tabi','trip');
		CREATE TEMP TABLE word_groups(word_id INT, group_id INT, PRIMARY KEY(word_id, group_id));
		INSERT INTO word_groups VALUES (1,8),(1,7),(1,6),(2,5),(3,4),(4,3),(5,2),(6,1),(7,9),(8,10);
		CREATE TEMP TABLE progress(user_id INT, item_type TEXT, item_id INT, correct_cnt INT);
	`)
	f := signedAccessFixture(t, db)
	first := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	second := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:pro"})
	check := func(token, term string, more bool, exact string, expected ...string) {
		t.Helper()
		data := f.request(t, token, "GET", "/words/saved?q="+url.QueryEscape(term), "", 200)
		var page struct {
			Items []struct {
				Kana         string `json:"kana"`
				Kanji        string `json:"kanji"`
				English      string `json:"english"`
				PartOfSpeech string `json:"part_of_speech"`
				JLPT         int    `json:"jlpt"`
				ExactMatch   *bool  `json:"exact_match"`
			} `json:"items"`
			HasMore *bool `json:"has_more"`
		}
		decoder := json.NewDecoder(bytes.NewReader(data))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&page); err != nil {
			t.Fatal(err)
		}
		var got []string
		for _, word := range page.Items {
			if word.Kana == "" || word.English == "" || word.PartOfSpeech != "noun" || word.JLPT != 5 {
				t.Fatalf("missing learning fields: %s", data)
			}
			if word.ExactMatch == nil || *word.ExactMatch != (word.Kanji == exact) {
				t.Fatalf("incorrect exact match for %q: %s", term, data)
			}
			got = append(got, word.Kanji)
		}
		if !slices.Equal(got, expected) || page.Items == nil || page.HasMore == nil || *page.HasMore != more {
			t.Fatalf("search %q: %s, want %v, has_more=%v", term, data, expected, more)
		}
	}
	check(first, "空", true, "空", "空", "空色", "青空", "夜空", "秋空")
	check(first, "  SKY ", true, "空", "空", "空色", "青空", "夜空", "秋空")
	check(first, "そら", false, "空", "空", "空色")
	check(first, "sOrA", false, "空", "空", "空色")
	check(first, "空港", false, "")
	check(first, "air", false, "", "空色")
	check(second, "空", false, "", "空港")
	check(second, "空色", false, "")
	for _, token := range []string{first, second} {
		check(token, "空気", false, "")
		check(token, "trip", false, "")
	}
	f.request(t, first, "GET", "/words/search?q=SKY", "", 403)
	dictionary := f.request(t, second, "GET", "/words/search?q=SKY", "", 200)
	if !bytes.Contains(dictionary, []byte(`"total":6`)) {
		t.Fatalf("ordinary search was affected: %s", dictionary)
	}
}

func TestLibrarySearchRestoresPersonalGroupIDs(t *testing.T) {
	db := testdb.Open(t, `
		CREATE TEMP TABLE users(id INT PRIMARY KEY, clerk_id TEXT UNIQUE);
		INSERT INTO users VALUES (11,'user_one'),(22,'user_two');
		CREATE TEMP TABLE groups(id INT PRIMARY KEY, user_id INT);
		INSERT INTO groups VALUES (1,11),(2,11),(3,22),(4,NULL);
		CREATE TEMP TABLE vocabulary_library_equivalents(canonical_id INT, duplicate_id INT);
		CREATE TEMP TABLE words(id INT PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT,
			part_of_speech TEXT, jlpt INT, level INT, audio_path TEXT);
		INSERT INTO words(id,kanji) VALUES (7,'空'), (8,'雲');
		CREATE TEMP TABLE kanji(id INT PRIMARY KEY, character TEXT, heisig_en TEXT);
		INSERT INTO kanji VALUES (7,'空','sky'), (8,'雲','cloud');
		CREATE TEMP TABLE progress(user_id INT, item_type TEXT, item_id INT, correct_cnt INT);
		CREATE TEMP TABLE word_groups(word_id INT, group_id INT, PRIMARY KEY(word_id, group_id));
		CREATE TEMP TABLE kanji_groups(kanji_id INT, group_id INT, PRIMARY KEY(kanji_id, group_id));
		INSERT INTO word_groups VALUES (7,3),(7,4),(8,1);
		INSERT INTO kanji_groups VALUES (7,3),(7,4),(8,2);
	`)
	f := signedAccessFixture(t, db)
	first := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:pro"})
	second := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:pro"})
	for _, tc := range []struct {
		search, items, body string
		nextGroup           int64
	}{
		{"/words/search", "/words", `{"word_id":7}`, 1},
		{"/kanji", "/kanji", `{"kanji_id":7}`, 2},
	} {
		check := func(token, query string, id int, groups ...int64) {
			t.Helper()
			var page struct {
				Items []struct {
					ID     int     `json:"id"`
					Groups []int64 `json:"group_ids"`
				} `json:"items"`
			}
			data := f.request(t, token, "GET", tc.search+"?limit=1"+query, "", 200)
			if err := json.Unmarshal(data, &page); err != nil {
				t.Fatal(err)
			}
			if len(page.Items) != 1 || page.Items[0].ID != id || page.Items[0].Groups == nil ||
				!slices.Equal(page.Items[0].Groups, groups) {
				t.Fatalf("%s%s: got %s, expected item %d with groups %v", tc.search, query, data, id, groups)
			}
		}
		check(first, "&user_id=22", 7)
		check(second, "", 7, 3)
		f.request(t, first, "POST", "/groups/2"+tc.items, tc.body, 200)
		f.request(t, first, "POST", "/groups/1"+tc.items, tc.body, 200)
		check(first, "", 7, 1, 2)
		check(first, "&group_id=2", 7, 1, 2)
		check(first, "&offset=1", 8, tc.nextGroup)
		f.request(t, first, "DELETE", "/groups/1"+tc.items+"/7", "", 200)
		check(first, "", 7, 2)
		f.request(t, first, "DELETE", "/groups/2"+tc.items+"/7", "", 200)
		check(first, "", 7)
		check(second, "&user_id=11", 7, 3)
	}
}
