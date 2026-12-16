package flashcard

import "testing"

func TestReviewedCards(t *testing.T) {
	for _, c := range []struct{ written, kana, expected, gloss string }{
		{"方々", "ほうぼう", "ほうぼう", "here and there"}, {"真面目", "しんめんもく", "しんめんもく", "true character"},
		{"とじまり", "とじ", "とじまり", "source"}, {"ぶんれつ", "ぶん れつ", "ぶんれつ", "source"},
		{"ずぶぬれ", "ずぶ", "ずぶぬれ", "source"}, {"こくもつ", "こく", "こくもつ", "source"}, {"じゅんかん", "じゅんか", "じゅんかん", "source"},
		{"方々", "かたがた", "かたがた", "source"},
	} {
		original := "source"
		row := flashcardCandidate{Written: &c.written, Reading: &c.kana, Question: FlashcardContent{Kana: &c.kana}, Answer: FlashcardContent{English: &original}}
		if err := row.AfterFind(nil); err != nil {
			t.Fatal(err)
		}
		card := row.card(&FlashcardConfig{ShuffleOptions: true}, []FlashcardContent{{English: &original}})
		if *card.Question.Kana != c.expected || *card.Options[card.CorrectIndex].English != c.gloss || card.Question.Kanji != nil || len(card.Context) == 0 {
			t.Fatal(c)
		}
	}
}
