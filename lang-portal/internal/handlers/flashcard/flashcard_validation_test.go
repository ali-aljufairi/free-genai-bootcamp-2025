package flashcard

import (
	"encoding/json"
	"errors"
	"testing"
)

func TestGradeUsesStoredIDAndZeroBasedKey(t *testing.T) {
	kana, cat, dog := "ねこ", "cat", "dog"
	card := Flashcard{
		ID: 19, Type: FlashcardTypeWord, ItemType: "word", ItemID: 417,
		Question: FlashcardContent{Kana: &kana}, Answer: FlashcardContent{English: &cat},
		Options: []FlashcardContent{{English: &cat}, {English: &dog}}, CorrectIndex: 0,
	}
	snapshot := &flashcardSnapshot{
		Config: FlashcardConfig{FlashcardType: FlashcardTypeWord},
		Cards:  []Flashcard{card}, CardCount: 1,
	}
	var input FlashcardSubmission
	if err := json.Unmarshal([]byte(`{"session_id":12,"answers":[{"question_id":19,"answer":0}]}`), &input); err != nil {
		t.Fatal(err)
	}
	result, err := gradeFlashcards(snapshot, input)
	if err != nil || result.Score != 1 || result.Results[0].ItemID != 417 || result.Results[0].CardID != 19 {
		t.Fatalf("graded %+v (%v)", result, err)
	}

	for _, invalid := range []func(*Flashcard){
		func(c *Flashcard) { c.ItemType = "kanji" },
		func(c *Flashcard) { c.ItemID = 0 },
		func(c *Flashcard) { c.Question = FlashcardContent{} },
		func(c *Flashcard) { c.Options = []FlashcardContent{c.Answer, {}} },
		func(c *Flashcard) { c.Options = []FlashcardContent{c.Answer, c.Answer} },
		func(c *Flashcard) { c.CorrectIndex = 1 },
	} {
		snapshot.Cards[0] = card
		invalid(&snapshot.Cards[0])
		if _, err := gradeFlashcards(snapshot, input); !errors.Is(err, errInvalidSnapshot) {
			t.Errorf("accepted invalid card %+v: %v", snapshot.Cards[0], err)
		}
	}
}
