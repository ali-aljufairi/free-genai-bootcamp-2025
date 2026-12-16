package quiz

import (
	"math/rand/v2"

	"gorm.io/gorm"
)

const readingPassageSQL = `COALESCE(
    CASE WHEN jsonb_typeof(j.raw_data->'general'->'txt_read') = 'string'
         THEN NULLIF(TRIM(j.raw_data->'general'->>'txt_read'), '') END,
    NULLIF(q.passage, j.raw_data->'general'->>'text_read_en'))`

const HasReadingPassageSQL = readingPassageSQL + ` COLLATE "C" ~ '(^|>)[^<>]*[ぁ-ゖァ-ヺ一-龯]'`

// Match the practice screen's plain-text choices, then collapse Unicode whitespace
// (including full-width spaces) independently of the database locale.
const plainChoiceSQL = `regexp_replace(
    regexp_replace(
        regexp_replace(
            regexp_replace(choice #>> '{}', '<br[[:space:]]*/{0,1}[[:space:]]*>|</(p|div|tr|li)>', ' ', 'gi'),
            '<rt>', '（', 'gi'),
        '</rt>', '）', 'gi'),
    '<[^>]*>', '', 'g')`

const normalizedChoiceSQL = `btrim(regexp_replace(
    replace(replace(replace(replace(replace(replace(` + plainChoiceSQL + `,
        '&nbsp;', ' '), '&amp;', '&'), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', '''') COLLATE "C",
    U&'[\0009-\000D\0020\0085\00A0\1680\2000-\200A\2028\2029\202F\205F\3000]+', ' ', 'g'))`

const ValidQuestionSQL = `NULLIF(TRIM(q.question_text), '') IS NOT NULL
    AND CASE WHEN jsonb_typeof(q.answers) = 'array' THEN
        jsonb_array_length(q.answers) >= 2
        AND q.correct_answer_index BETWEEN 0 AND jsonb_array_length(q.answers) - 1
        AND NOT EXISTS (
            SELECT FROM (
                SELECT jsonb_typeof(choice) AS kind, ` + normalizedChoiceSQL + ` AS visible_choice
                FROM jsonb_array_elements(q.answers) choice
            ) AS choices
            GROUP BY kind, visible_choice
            HAVING kind <> 'string' OR visible_choice = '' OR count(*) > 1
        )
    ELSE FALSE END`

func questions(db *gorm.DB, kind Kind, userID int64, config Config) ([]Question, error) {
	if kind == Clips {
		return clipQuestions(db, userID, config)
	}
	table, tag, passage := "jlpt_reading_questions AS q", "read", readingPassageSQL
	if kind == Grammar {
		table, tag = "jlpt_grammar_questions AS q", "grammar"
		passage = "CASE WHEN q.question_type = 'passage_grammar' THEN NULLIF(j.raw_data->'general'->>'txt_read', '') END"
	}
	query := db.Table(table).
		Select(`
            q.id, q.question_id, q.question_type, q.question_text, q.answers,
            q.correct_answer_index AS correct_index, j.level,
            COALESCE(NULLIF(TRIM(q.explanations->>'en'), ''), q.explanation) AS explanation,
            q.explanations->>'grammar_point' AS grammar_key,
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
	var grammarKeys []string
	for i := range picks {
		picks[i].prepare(config.ShuffleOptions, rand.Shuffle)
		if kind == Grammar && (picks[i].GrammarKey != "" || picks[i].Feedback.Explanation == "") {
			grammarKeys = append(grammarKeys, picks[i].referenceKeys()...)
		}
	}
	if len(grammarKeys) != 0 {
		var points []grammarPoint
		if err := db.Table("grammar_points").Select("id, base_form, level").
			Where("base_form IN ?", grammarKeys).Find(&points).Error; err != nil {
			return nil, err
		}
		for i := range picks {
			picks[i].linkGrammarPoint(points)
		}
	}
	return picks, nil
}

func (q *Question) prepare(shuffle bool, permute func(int, func(int, int))) {
	q.Feedback = parseFeedback(q.Explanation, len(q.Answers))
	if shuffle {
		q.shuffle(permute)
	}
}

func (q *Question) shuffle(permute func(int, func(int, int))) {
	permute(len(q.Answers), func(i, j int) {
		q.Answers[i], q.Answers[j] = q.Answers[j], q.Answers[i]
		if q.Feedback != nil && len(q.Feedback.Glosses) != 0 {
			q.Feedback.Glosses[i], q.Feedback.Glosses[j] = q.Feedback.Glosses[j], q.Feedback.Glosses[i]
		}
		switch q.CorrectIndex {
		case i:
			q.CorrectIndex = j
		case j:
			q.CorrectIndex = i
		}
	})
}
