//go:build cgo

package flashcard

import (
	"encoding/json"
	"strings"
	"testing"
)

const automaticWords = `{
	"content_source":"srs","automatic_review":true,"flashcard_type":"word",
	"word_options":{"show_romaji":true,"ask_for_kanji":true},
	"course_id":91,"group_id":7,"unit_id":92,
	"filters":{"jlpt_levels":[1],"parts_of_speech":["verb"],"difficulty_levels":[9],"has_kanji":false},
	"card_count":5,"shuffle_options":true
}`

func issueAutomatic(t *testing.T, h *FlashcardHandler, body string) FlashcardSession {
	t.Helper()
	var session FlashcardSession
	data := testRequest(t, h, 7, "/start", body, 201)
	if err := json.Unmarshal([]byte(data), &session); err != nil {
		t.Fatal(err)
	}
	if !session.Config.AutomaticReview || session.Config.GroupID != nil || session.Config.CourseID != nil ||
		session.Config.UnitID != nil || len(session.Config.Filters.JLPTLevels) != 0 || len(session.Config.Filters.PartsOfSpeech) != 0 {
		t.Fatalf("inherited filters survived: %+v", session.Config)
	}
	seen := map[string]bool{}
	for _, card := range session.Cards {
		prompt := card.Question.displayKey()
		if seen[prompt] || prompt == "" || prompt == card.Answer.displayKey() || !card.validChoices() {
			t.Fatalf("invalid card: %+v", card)
		}
		seen[prompt] = true
	}
	return session
}

func TestAutomaticReviewIgnoresPracticeFiltersAndPreservesIdentity(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO words (id,kana,kanji,english,part_of_speech,jlpt) VALUES
			(11,NULL,'雲','cloud','noun',4),
			(12,'うみ',NULL,'sea','noun',3),
			(13,'あめ','雨',NULL,'noun',2),
			(14,NULL,NULL,'play','verb',3);
		INSERT INTO progress (user_id,item_type,item_id,next_due) VALUES
			(7,'word',11,'2020-01-01'), (7,'word',12,'2020-01-02'),
			(7,'word',13,'2020-01-03'), (7,'word',14,'2020-01-04'),
			(7,'word',23,'2020-01-05'), (7,'word',54,'2020-01-06'),
			(7,'word',417,'2099-01-01'), (8,'word',932,'2019-01-01');`)
	session := issueAutomatic(t, h, automaticWords)
	if len(session.Cards) != 5 {
		t.Fatalf("expected five cards: %+v", session.Cards)
	}
	expected := []string{"cloud", "sea", "あめ", "verb", "monkey"}
	answers := make([]FlashcardAnswer, 0, len(expected))
	for i, card := range session.Cards {
		if got := card.Answer.displayKey(); got != expected[i] {
			t.Fatalf("answer %d = %q, want %q", i, got, expected[i])
		}
		for _, option := range card.Options {
			if (card.Answer.English != nil) != (option.English != nil) || (card.Answer.Kana != nil) != (option.Kana != nil) {
				t.Fatalf("mixed answer fields: %+v", card)
			}
		}
		answers = append(answers, FlashcardAnswer{CardID: card.ID, Answer: &card.CorrectIndex})
	}
	submission, err := json.Marshal(FlashcardSubmission{SessionID: session.ID, Answers: answers})
	if err != nil {
		t.Fatal(err)
	}
	testRequest(t, h, 7, "/submit", string(submission), 200)
	checkCount(t, h.db, "SELECT COUNT(*) FROM progress WHERE user_id=7 AND item_id IN (11,12,13,14,23) AND correct_cnt=1", 5)
	checkCount(t, h.db, "SELECT COUNT(*) FROM progress WHERE (user_id=8 OR item_id IN (54,417)) AND seen_cnt>0", 0)
	next := issueAutomatic(t, h, automaticWords)
	if len(next.Cards) != 1 || next.Cards[0].ItemID != 54 {
		t.Fatalf("unexpected remaining queue: %+v", next.Cards)
	}
}

func TestAutomaticReviewKanjiWithoutMeanings(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO kanji (id,character,onyomi,kunyomi,meanings) VALUES
			(11,'空','クウ',NULL,'[]'),(12,'山',NULL,'やま',NULL),
			(13,'川','セン','かわ',NULL),(14,'天',NULL,NULL,'[]');
		INSERT INTO progress(user_id,item_type,item_id,next_due) VALUES
			(7,'kanji',11,'2020-01-01'),(7,'kanji',12,'2020-01-02'),
			(7,'kanji',14,'2020-01-03'),(7,'kanji',417,'2020-01-04');`)
	s := issueAutomatic(t, h, `{"content_source":"srs","automatic_review":true,"flashcard_type":"kanji",
		"card_count":10,"kanji_options":{"show_character":true,"ask_for_english":true}}`)
	if len(s.Cards) != 3 || s.Cards[0].Answer.displayKey() != "クウ" || s.Cards[1].Answer.displayKey() != "やま" || s.Cards[2].Answer.displayKey() != "cat" {
		t.Fatalf("unexpected kanji review: %+v", s.Cards)
	}
}

func TestAutomaticReviewExcludesConflictingPromptsAndEmptyChoices(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO words (id,kana,english) VALUES
			(1,'はし','bridge'),(2,' はし ','chopsticks'),(3,'  ','empty'),
			(4,'うみ','sea'),(5,'うみ',' SEA '),(6,'あ','あ');
		INSERT INTO progress(user_id,item_type,item_id,next_due)
			SELECT 7,'word',id,'2020-01-01' FROM words WHERE id <= 6;`)
	s := issueAutomatic(t, h, automaticWords)
	if len(s.Cards) != 1 || s.Cards[0].ItemID != 4 {
		t.Fatalf("ambiguous, duplicate or blank prompt was issued: %+v", s.Cards)
	}
	execFixture(t, h.db, "DELETE FROM words WHERE id NOT IN (4,5)")
	s = issueAutomatic(t, h, automaticWords)
	if len(s.Cards) != 0 || s.ID != 0 {
		t.Fatal("a single answer cannot form a valid choice set")
	}
	testRequest(t, h, 7, "/start", strings.Replace(automaticWords, `"srs"`, `"unit"`, 1), 400)
}
