package quiz

import (
	"math/rand/v2"
	"regexp"
	"strings"

	"gorm.io/gorm"
)

const readingPassageSQL = `COALESCE(
    CASE WHEN jsonb_typeof(j.raw_data->'general'->'txt_read') = 'string'
         THEN NULLIF(TRIM(j.raw_data->'general'->>'txt_read'), '') END,
    NULLIF(q.passage, j.raw_data->'general'->>'text_read_en'))`

const HasReadingPassageSQL = readingPassageSQL + ` COLLATE "C" ~ '(^|>)[^<>]*[ぁ-ゖァ-ヺ一-龯]'`

const ValidQuestionSQL = `NULLIF(TRIM(q.question_text), '') IS NOT NULL
    AND CASE WHEN jsonb_typeof(q.answers) = 'array' THEN
        jsonb_array_length(q.answers) >= 2
        AND q.correct_answer_index BETWEEN 0 AND jsonb_array_length(q.answers) - 1
        AND NOT EXISTS (SELECT FROM jsonb_array_elements(q.answers) choice
            WHERE jsonb_typeof(choice) <> 'string' OR TRIM(choice #>> '{}') = '')
    ELSE FALSE END`

func questions(db *gorm.DB, kind Kind, userID int64, config Config) ([]Question, error) {
	table, tag, passage := "jlpt_reading_questions AS q", "read", readingPassageSQL
	if kind == Grammar {
		table, tag = "jlpt_grammar_questions AS q", "grammar"
		passage = "CASE WHEN q.question_type = 'passage_grammar' THEN NULLIF(j.raw_data->'general'->>'txt_read', '') END"
	}
	query := db.Table(table).
		Select(`
            q.id, q.question_id, q.question_type, q.question_text, q.answers,
            q.correct_answer_index AS correct_index, j.level,
            COALESCE(NULLIF(BTRIM(q.explanations->>'en', E' \t\r\n'), ''), q.explanation) AS explanation,
            `+passage+" AS passage").
		Joins("JOIN jlpt_questions j ON q.question_id = j.id").
		Joins("LEFT JOIN progress p ON p.user_id = ? AND p.item_type = ? AND p.item_id = q.id", userID, kind.progressType()).
		Where("j.tag = ?", tag).
		Where(ValidQuestionSQL)
	if kind == Reading {
		query = query.Where(HasReadingPassageSQL)
	}
	if config.QuestionType != "all" {
		query = query.Where("q.question_type = ?", config.QuestionType)
	}
	if config.Level > 0 {
		query = query.Where("j.level = ?", config.Level)
	}
	if config.UseSRS {
		query = query.Where("p.next_due <= NOW()").Order("p.next_due, p.item_id")
	} else {
		threshold := 3
		if config.RequiredCorrectCount != nil {
			threshold = *config.RequiredCorrectCount
		}
		query = query.Where("COALESCE(p.correct_cnt, 0) < ?", threshold).Order("RANDOM()")
	}
	picks := make([]Question, 0, config.QuestionCount)
	if err := query.Limit(config.QuestionCount).Find(&picks).Error; err != nil {
		return nil, err
	}
	for i := range picks {
		picks[i].prepare(config.ShuffleOptions)
	}
	return picks, nil
}

var (
	importSeparator = regexp.MustCompile(`(?m)(^|>)(?:[ \t\r]|&nbsp;)*#{3,}(?:[ \t\r]|&nbsp;)*(<|$)`)
	grammarHeading  = regexp.MustCompile(`(?m)(^|>)([ \t]*(?:■[ \t]*)?)Ngữ pháp(:?[ \t\r]*)(<|$)`)
	formattingOnly  = regexp.MustCompile(`(?i)^(?:\s|&nbsp;|</?(?:div|p|br|i|span|b|strong|u)(?:\s+[^>]*)?/?>)*$`)
)

func (q *Question) prepare(shuffleOptions bool) {
	if q.Explanation != nil {
		text := importSeparator.ReplaceAllString(*q.Explanation, "$1$2")
		text = strings.TrimSpace(grammarHeading.ReplaceAllString(text, "${1}${2}Grammar${3}${4}"))
		if !formattingOnly.MatchString(text) {
			q.Explanation = &text
			return
		}
		q.Explanation = nil
	}
	if shuffleOptions {
		q.shuffle()
	}
}

func (q *Question) shuffle() {
	rand.Shuffle(len(q.Answers), func(i, j int) {
		q.Answers[i], q.Answers[j] = q.Answers[j], q.Answers[i]
		switch q.CorrectIndex {
		case i:
			q.CorrectIndex = j
		case j:
			q.CorrectIndex = i
		}
	})
}
