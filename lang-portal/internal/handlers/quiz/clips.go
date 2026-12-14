package quiz

import (
	"math/rand/v2"

	"gorm.io/gorm"
)

const clipColumns = `c.id, c.source, c.transcribed, c.series_title AS series, c.item_title AS title,
    c.season_number AS season, c.episode_number AS episode, c.start_ms, c.end_ms,
    c.japanese_text AS japanese, c.english_text AS english, CASE WHEN c.source = 'youtube' THEN c.media_url ELSE '' END AS media_url`

// clipPoolSize bounds the wrong-answer pool read for each set.
const clipPoolSize = 300

func clipQuestions(db *gorm.DB, userID int64, config Config) ([]Question, error) {
	query := db.Table("media_clips AS c").Select(clipColumns).
		Joins("LEFT JOIN progress p ON p.user_id = c.user_id AND p.item_type = ? AND p.item_id = c.id", Clips.progressType()).
		Where("c.user_id = ?", userID)
	if config.Series != "" {
		query = query.Where("c.series_title = ?", config.Series)
	}
	if config.QuestionType == ClipMeaning {
		query = query.Where("c.english_text IS NOT NULL")
	}
	if config.UseSRS {
		query = query.Where("p.next_due <= NOW()").Order("p.next_due, c.id")
	} else {
		threshold := 3
		if config.RequiredCorrectCount != nil {
			threshold = *config.RequiredCorrectCount
		}
		query = query.Where("COALESCE(p.correct_cnt, 0) < ?", threshold).Order("RANDOM()")
	}
	var picks []clipRow
	if err := query.Limit(config.QuestionCount).Find(&picks).Error; err != nil {
		return nil, err
	}
	if len(picks) == 0 {
		return []Question{}, nil
	}
	var pool []clipRow
	err := db.Table("media_clips AS c").Select(clipColumns).
		Where("c.user_id = ?", userID).
		Order(gorm.Expr("(c.series_title = ?) DESC, RANDOM()", config.Series)).
		Limit(clipPoolSize).Find(&pool).Error
	if err != nil {
		return nil, err
	}
	rng := rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	return buildClipQuestions(picks, pool, config.QuestionType, rng), nil
}
