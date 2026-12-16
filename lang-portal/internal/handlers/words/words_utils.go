package words

import (
	"lang-portal/internal/curriculum"
	"lang-portal/internal/database/models"
)

func convertModelToWord(w models.Word) Word {
	if w.Kanji != nil {
		if r, ok := curriculum.ReviewedReading(*w.Kanji, w.Kana); ok {
			w.Kanji, w.Kana, w.Romaji = &r.Written, r.Kana, r.Romaji
			if r.Gloss != "" {
				w.English = r.Gloss
			}
			if r.Written == "ワイシャツにアイロンをかける" {
				w.PartOfSpeech = "phrase"
			}
		}
	}
	return Word{
		ID:           w.ID,
		GroupIDs:     w.GroupIDs,
		Kana:         w.Kana,
		Kanji:        w.Kanji,
		Romaji:       w.Romaji,
		English:      w.English,
		PartOfSpeech: w.PartOfSpeech,
		JLPT:         w.JLPT,
		Level:        w.Level,
		CorrectCount: w.CorrectCount,
		AudioPath:    w.AudioPath,
	}
}

func convertModelsToWords(words []models.Word) []Word {
	result := make([]Word, len(words))
	for i, w := range words {
		result[i] = convertModelToWord(w)
	}
	return result
}
