//go:build cgo

package flashcard

import (
	"reflect"
	"testing"
)

func TestFlashcardRevealsKeepDistractorIdentityAndGrade(t *testing.T) {
	h := newTestHandler(t)
	for _, kind := range []FlashcardType{FlashcardTypeWord, FlashcardTypeKanji} {
		t.Run(string(kind), func(t *testing.T) {
			config := FlashcardConfig{
				FlashcardType: kind, ContentSource: ContentSourceJLPT, CardCount: 4,
				ShuffleOptions: true,
				WordOptions:    &WordPracticeOptions{ShowKana: true, AskForEnglish: true},
				KanjiOptions:   &KanjiPracticeOptions{ShowCharacter: true, AskForEnglish: true},
			}
			execFixture(t, h.db, "UPDATE kanji SET onyomi = 'ビョウ', kunyomi = 'ねこ' WHERE id = 417")
			cards, err := h.generateFlashcards(42, &config)
			if err != nil {
				t.Fatal(err)
			}
			var cat *Flashcard
			for i := range cards {
				if cards[i].ItemID == 417 {
					cat = &cards[i]
					break
				}
			}
			if cat == nil {
				t.Fatal("missing cat card")
			}
			before := *cat
			h.attachFlashcardReveals(kind, cards)
			reveal := cat.Reveal
			if reveal == nil {
				t.Fatal("missing reveal")
			}
			cat.Reveal = nil
			if !reflect.DeepEqual(*cat, before) {
				t.Fatal("reveal changed the grading snapshot")
			}
			if kind == FlashcardTypeWord {
				if reveal.Correct.Kanji == nil || *reveal.Correct.Kanji != "猫" ||
					reveal.Correct.Kana == nil || *reveal.Correct.Kana != "ねこ" ||
					reveal.Correct.PartOfSpeech == nil || *reveal.Correct.PartOfSpeech != "noun" ||
					reveal.Correct.English == nil || *reveal.Correct.English != "cat" {
					t.Fatalf("wrong word reveal: %+v", reveal.Correct)
				}
				for i, choice := range cat.Options {
					if *choice.English == "dog" {
						dog := reveal.Choices[i]
						if dog.Kanji == nil || *dog.Kanji != "犬" || dog.Kana == nil || *dog.Kana != "いぬ" {
							t.Fatalf("wrong dog reveal: %+v", dog)
						}
						return
					}
				}
				t.Fatal("missing expected dog distractor")
			}
			if reveal.Correct.Onyomi == nil || *reveal.Correct.Onyomi != "ビョウ" ||
				reveal.Correct.Kunyomi == nil || *reveal.Correct.Kunyomi != "ねこ" {
				t.Fatalf("wrong kanji readings: %+v", reveal.Correct)
			}
		})
	}
}
