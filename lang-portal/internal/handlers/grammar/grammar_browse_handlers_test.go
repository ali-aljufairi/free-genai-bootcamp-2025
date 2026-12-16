package grammar

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
	"lang-portal/internal/handlers/furigana"
	"lang-portal/internal/repositories"
	"lang-portal/internal/testdb"
)

func grammarDetailApp(userID int64, dbStore *repositories.GrammarStore) *fiber.App {
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", userID)
		return c.Next()
	})
	app.Get("/:id", NewGrammarBrowseHandler(dbStore).GetGrammarPointDetail)
	return app
}

func TestGrammarDetailFuriganaOptInAndLearnerIsolation(t *testing.T) {
	db := testdb.Open(t, `
		CREATE TEMP TABLE grammar_points (id BIGINT PRIMARY KEY, key TEXT, base_form TEXT, level TEXT, structure TEXT);
		CREATE TEMP TABLE grammar_examples (id BIGINT PRIMARY KEY, grammar_id BIGINT, japanese TEXT, english TEXT);
		CREATE TEMP TABLE grammar_details (grammar_id BIGINT, meaning TEXT, notes TEXT, caution TEXT, fun_fact TEXT);
		CREATE TEMP TABLE grammar_readings (grammar_id BIGINT, kanji TEXT, reading TEXT, position INT);
		CREATE TEMP TABLE progress (user_id BIGINT, item_type TEXT, item_id BIGINT);
		CREATE TEMP TABLE words (kanji TEXT, jlpt INT);
		INSERT INTO grammar_points VALUES (1, 'まで', 'Noun + まで', 'N5', 'Noun + まで');
		INSERT INTO grammar_examples VALUES
			(1, 1, '[SYNONYM] までに', 'By ~'),
			(2, 1, '学校まで行く。', 'Go as far as the school.'),
			(3, 1, '[SYNONYM] へ', 'Direction');
		INSERT INTO progress VALUES (41, 'grammar', 1);
		INSERT INTO words VALUES ('学校', 5);
	`)
	store := repositories.NewGrammarStore(db)

	var base map[string]json.RawMessage
	res, err := grammarDetailApp(41, store).Test(httptest.NewRequest("GET", "/1", nil), -1)
	if err != nil {
		t.Fatal(err)
	}
	if res.StatusCode != 200 || json.NewDecoder(res.Body).Decode(&base) != nil {
		res.Body.Close()
		t.Fatalf("non-opt-in response status = %d", res.StatusCode)
	}
	res.Body.Close()
	if _, ok := base["furigana"]; ok {
		t.Fatal("furigana was returned without opt-in")
	}

	for _, tc := range []struct {
		userID      int64
		wantLearned bool
	}{
		{userID: 41, wantLearned: true},
		{userID: 42, wantLearned: false},
	} {
		res, err := grammarDetailApp(tc.userID, store).Test(httptest.NewRequest("GET", "/1?furigana=1", nil), -1)
		if err != nil {
			t.Fatal(err)
		}
		var response struct {
			Examples  []repositories.GrammarExample  `json:"examples"`
			Relations []repositories.GrammarRelation `json:"relations"`
			IsLearned bool                           `json:"is_learned"`
			Furigana  [][]furigana.Span              `json:"furigana"`
		}
		decodeErr := json.NewDecoder(res.Body).Decode(&response)
		res.Body.Close()
		if res.StatusCode != 200 || decodeErr != nil {
			t.Fatalf("opt-in response status = %d, decode error = %v", res.StatusCode, decodeErr)
		}
		if len(response.Examples) != 1 || len(response.Furigana) != 1 || len(response.Furigana[0]) != 2 || response.Furigana[0][0].Kana != "がっこう" || response.Furigana[0][1].Kana != "い" {
			t.Fatalf("annotation order/content mismatch: %+v", response)
		}
		if len(response.Relations) != 2 ||
			response.Relations[0].Pattern != "までに" ||
			response.Relations[0].Description != "まで marks an endpoint (until). までに marks a deadline (by)." ||
			response.Relations[1].Pattern != "へ" || response.Relations[1].Description != "Direction" {
			t.Fatalf("wrong grammar relations: %+v", response.Relations)
		}
		if response.IsLearned != tc.wantLearned {
			t.Fatalf("user %d learned status = %v, want %v", tc.userID, response.IsLearned, tc.wantLearned)
		}
		if !strings.Contains(response.Examples[0].Japanese, "学校") {
			t.Fatalf("wrong example returned: %+v", response.Examples)
		}
	}
}
