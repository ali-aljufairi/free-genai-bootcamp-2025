package quiz

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
)

func choice(id int64, index int) Answer {
	return Answer{QuestionID: id, Answer: &index}
}

func TestGradeIssuedChoicesBySourceID(t *testing.T) {
	issued := []Question{
		{ID: 932, QuestionID: 10, Answers: []string{"海", "空", "山"}, CorrectIndex: 1},
		{ID: 417, QuestionID: 10, Answers: []string{"猫", "鳥"}, CorrectIndex: 0},
	}
	for _, kind := range []Kind{Grammar, Reading} {
		answers := Submission{SessionID: 4000, Answers: []Answer{choice(417, 1), choice(932, 1)}}
		got, err := grade(kind, issued, answers, 37*time.Second)
		if err != nil {
			t.Fatal(err)
		}
		if got.SessionID != 4000 || got.Duration != 37 || got.Total != 2 || got.Score != 1 || got.Percentage != 50 || got.WrongCount != 1 || got.CorrectCount != 1 {
			t.Fatalf("wrong totals: %+v", got)
		}
		if got.Results[0].ItemID != 932 || !got.Results[0].IsCorrect || got.Results[1].ItemID != 417 || got.Results[1].IsCorrect || got.Results[1].ItemType != kind {
			t.Fatalf("wrong item results: %+v", got.Results)
		}
	}
}

func TestInvalidSubmissions(t *testing.T) {
	questions := []Question{{ID: 417, Answers: []string{"A", "B"}}, {ID: 932, Answers: []string{"X", "Y"}}}
	for name, answers := range map[string][]Answer{
		"empty":        nil,
		"incomplete":   {choice(417, 0)},
		"duplicate":    {choice(417, 0), choice(417, 0)},
		"foreign":      {choice(417, 0), choice(666, 1)},
		"position":     {choice(1, 0), choice(2, 1)},
		"negative":     {choice(417, 0), choice(932, -1)},
		"past last":    {choice(417, 2), choice(932, 1)},
		"missing zero": {{QuestionID: 417}, choice(932, 1)},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := grade(Reading, questions, Submission{Answers: answers}, time.Minute); !errors.Is(err, errAnswers) {
				t.Fatalf("got %v", err)
			}
		})
	}
}

func TestQuestionShufflingPreservesCorrectOption(t *testing.T) {
	q := Question{ID: 417, QuestionID: 32, Answers: []string{"A", "B", "C", "D"}, CorrectIndex: 2}
	for i := 0; i < 30; i++ {
		q.shuffle()
		if q.ID != 417 || q.QuestionID != 32 || q.Answers[q.CorrectIndex] != "C" {
			t.Fatalf("lost answer key: %+v", q)
		}
	}
}

func TestPreparePreservesExplanationReferences(t *testing.T) {
	choices := []string{"コミックを", "きき", "おんがくを", "ながら"}
	for _, tc := range []struct{ source, want string }{
		{"<p>(3)おんがくを (2)きき</p><i>###</i><p>Ngữ pháp</p>", "<p>(3)おんがくを (2)きき</p><i></i><p>Grammar</p>"},
		{"<div>2. Listen</div><div>&nbsp; ###&nbsp;</div>■ Ngữ pháp:<br>", "<div>2. Listen</div><div></div>■ Grammar:<br>"},
		{"Listen\n###\nThe second choice is correct.", "Listen\n\nThe second choice is correct."},
		{"「###」という記号。Ngữ pháp is a phrase.", "「###」という記号。Ngữ pháp is a phrase."},
	} {
		for _, shuffle := range []bool{true, false} {
			q := Question{Answers: slices.Clone(choices), CorrectIndex: 1, Explanation: &tc.source}
			q.prepare(shuffle)
			if q.Explanation == nil || *q.Explanation != tc.want || !slices.Equal(q.Answers, choices) || q.CorrectIndex != 1 {
				t.Fatalf("invalid explanation or choice order for %q: %+v", tc.source, q)
			}
		}
	}
}

func TestPrepareIgnoresEmptyExplanation(t *testing.T) {
	for _, text := range []string{"", " \t", "<p>###</p>", "<div>####</div>", "<div><br></div>", "&nbsp;"} {
		q := Question{Answers: []string{"空", "山"}, CorrectIndex: 1, Explanation: &text}
		q.prepare(true)
		if q.Explanation != nil || q.Answers[q.CorrectIndex] != "山" {
			t.Fatalf("unexpected content for %q: %+v", text, q)
		}
	}
}

func TestReviewAcrossLevels(t *testing.T) {
	config := Config{QuestionType: "all", QuestionCount: 10, UseSRS: true}
	if err := config.validate(Reading); err != nil {
		t.Fatal(err)
	}
	config.UseSRS = false
	if err := config.validate(Reading); err == nil {
		t.Fatal("all levels allowed outside review")
	}
	config.Level = 4
	config.QuestionType = "passage_grammar"
	if err := config.validate(Grammar); err != nil {
		t.Fatal(err)
	}
	if err := config.validate(Reading); err == nil {
		t.Fatal("grammar question type accepted in reading")
	}
}

func TestQuizEndpointsRequireAuthenticatedLearner(t *testing.T) {
	for _, kind := range []Kind{Grammar, Reading} {
		handler := New(nil, kind)
		app := fiber.New()
		app.Post("/start", handler.Start)
		app.Post("/submit", handler.Submit)
		app.Get("/history", handler.History)
		for _, input := range [][2]string{{"POST", "/start"}, {"POST", "/submit"}, {"GET", "/history"}} {
			req := httptest.NewRequest(input[0], input[1], strings.NewReader("{}"))
			req.Header.Set("Content-Type", "application/json")
			resp, err := app.Test(req)
			if err != nil {
				t.Fatal(err)
			}
			resp.Body.Close()
			if resp.StatusCode != http.StatusUnauthorized {
				t.Fatalf("%s %s: got %d", kind, input[1], resp.StatusCode)
			}
		}
	}
}

func TestAnswerRequiresExplicitZero(t *testing.T) {
	var data Submission
	err := json.Unmarshal([]byte(`{"session_id":5,"answers":[{"question_id":417},{"question_id":932,"answer":0}]}`), &data)
	if err != nil {
		t.Fatal(err)
	}
	if data.Answers[0].Answer != nil || data.Answers[1].Answer == nil || *data.Answers[1].Answer != 0 {
		t.Fatal("a missing choice must not be treated as the first option")
	}
}
