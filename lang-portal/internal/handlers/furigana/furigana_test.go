package furigana

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
)

func TestWarmUpReusesTheRequestTokenizer(t *testing.T) {
	if err := WarmUp(); err != nil {
		t.Fatal(err)
	}
	first, err := analyzer()
	if err != nil || first == nil {
		t.Fatalf("tokenizer unavailable after startup: %v", err)
	}
	if err := WarmUp(); err != nil {
		t.Fatal(err)
	}
	next, err := analyzer()
	if err != nil || next != first {
		t.Fatal("dictionary was not reused")
	}
	if spans := annotate(next, "学校"); len(spans) != 1 || spans[0].Kana != "がっこう" {
		t.Fatalf("unexpected reading after startup: %+v", spans)
	}
}

func TestAnnotateLinesGuardrails(t *testing.T) {
	if got, err := AnnotateLines(nil, context.Background(), nil); err != nil || len(got) != 0 {
		t.Fatalf("empty batch = %v, %v", got, err)
	}
	if _, err := AnnotateLines(nil, context.Background(), make([]string, 41)); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("41 lines error = %v", err)
	}
	if _, err := AnnotateLines(nil, context.Background(), []string{strings.Repeat("本", 8001)}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("8001 code points error = %v", err)
	}
}

func TestJapaneseStemsUseUnicodePositions(t *testing.T) {
	tok, err := analyzer()
	if err != nil {
		t.Fatal(err)
	}
	line := "🌤 学校で食べました。"
	spans := annotate(tok, line)
	if len(spans) != 2 {
		t.Fatalf("unexpected annotations %+v", spans)
	}
	if spans[0].Start != 2 || spans[0].End != 4 || spans[0].Kana != "がっこう" || spans[1].Kana != "た" || spans[1].lemma != "食べる" || string([]rune(line)[spans[1].Start:spans[1].End]) != "食" {
		t.Fatalf("position, kana or okurigana mismatch %+v", spans)
	}
	if got := annotate(tok, "かな English カナ"); len(got) != 0 {
		t.Fatal("annotated non-kanji")
	}
}

func TestReadingLimits(t *testing.T) {
	a := fiber.New()
	a.Post("/", Handler(nil))
	a.Post("/signed", func(c *fiber.Ctx) error { c.Locals("user_id", int64(1)); return c.Next() }, Handler(nil))
	for input, status := range map[string]int{"": 401, "[]": 400, `["` + strings.Repeat("本", 8001) + `"]`: 400, `["hello"]`: 200} {
		path := "/signed"
		if input == "" {
			path = "/"
			input = `["本"]`
		}
		req := httptest.NewRequest("POST", path, strings.NewReader(`{"lines":`+input+`}`))
		req.Header.Set("Content-Type", "application/json")
		response, err := a.Test(req, -1)
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != status || response.Header.Get("Cache-Control") != "private, no-store" {
			t.Fatalf("got %d, expected %d", response.StatusCode, status)
		}
	}
}

func TestLevelLookupUsesDictionaryForm(t *testing.T) {
	db := testdb.Open(t, `CREATE TEMP TABLE words(kanji TEXT,jlpt INT); INSERT INTO words VALUES ('学校',5),('食べる',4);`)
	a := fiber.New()
	a.Post("/", func(c *fiber.Ctx) error { c.Locals("user_id", int64(11)); return c.Next() }, Handler(db))
	req := httptest.NewRequest("POST", "/", strings.NewReader(`{"lines":["学校で食べた。","かな","新聞"]}`))
	req.Header.Set("Content-Type", "application/json")
	res, err := a.Test(req, -1)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var out struct{ Lines [][]Span }
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if len(out.Lines) != 3 || len(out.Lines[0]) != 2 || out.Lines[0][0].Level != 5 || out.Lines[0][1].Level != 4 || len(out.Lines[1]) != 0 || len(out.Lines[2]) != 1 || out.Lines[2][0].Level != 0 {
		t.Fatalf("invalid level lookup %+v", out)
	}
}
