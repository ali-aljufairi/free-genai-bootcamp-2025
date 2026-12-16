package flashcard

import (
	"gorm.io/gorm"
	"lang-portal/internal/curriculum"
)

// Apply the same reading to prompts, answers, distractors and automatic review.
// Context is separate so it cannot change prompt identity or selected fields.
func (row *flashcardCandidate) AfterFind(_ *gorm.DB) error {
	if row.Written != nil && row.Reading != nil {
		if r, ok := curriculum.ReviewedReading(*row.Written, *row.Reading); ok {
			row.Written, row.Reading = &r.Written, &r.Kana
			for _, c := range []*FlashcardContent{&row.Question, &row.Answer} {
				if c.Kana != nil {
					c.Kana = &r.Kana
				}
				if c.Kanji != nil {
					c.Kanji = &r.Written
				}
				if c.Romaji != nil {
					c.Romaji = &r.Romaji
				}
				if c.English != nil && r.Gloss != "" {
					c.English = &r.Gloss
				}
			}
		}
	}
	return nil
}
