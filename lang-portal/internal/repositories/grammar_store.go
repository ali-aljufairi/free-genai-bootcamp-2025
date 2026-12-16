package repositories

import (
	"encoding/json"
	"fmt"
	"strings"

	"gorm.io/gorm"
)

type GrammarStore struct {
	DB *gorm.DB
}

func NewGrammarStore(db *gorm.DB) *GrammarStore {
	return &GrammarStore{DB: db}
}

func (s *GrammarStore) GetUserJLPTLevel(userID int64) (int, error) {
	var level *int
	err := s.DB.Table("user_settings").
		Select("current_jlpt_level").
		Where("user_id = ?", userID).
		Scan(&level).Error

	if err != nil {
		return 5, err
	}

	if level == nil || *level < 1 || *level > 5 {
		return 5, nil
	}

	return *level, nil
}

func (s *GrammarStore) GetGrammarLevelsForUser(userID int64) ([]string, error) {
	userLevel, err := s.GetUserJLPTLevel(userID)
	if err != nil {
		return nil, err
	}
	return grammarLevels(userLevel), nil
}

func grammarLevels(level int) []string {
	allLevels := []string{"N5", "N4", "N3", "N2", "N1"}
	if level < 1 || level > 5 {
		level = 5
	}
	return allLevels[:6-level]
}

type GrammarPoint struct {
	ID        int64   `json:"id"`
	Key       string  `json:"key"`
	BaseForm  string  `json:"base_form"`
	Level     string  `json:"level"`
	Structure *string `json:"structure"`
}

type GrammarPointDetail struct {
	GrammarPoint
	Examples  []GrammarExample  `json:"examples"`
	Relations []GrammarRelation `json:"relations"`
	Details   *GrammarDetails   `json:"details"`
	Readings  []GrammarReading  `json:"readings"`
}

type GrammarRelation struct {
	ID          int64  `json:"id"`
	Pattern     string `json:"pattern"`
	Description string `json:"description"`
}

type GrammarExample struct {
	ID       int64  `json:"id"`
	Japanese string `json:"japanese"`
	English  string `json:"english"`
}

type GrammarDetails struct {
	Meaning *string  `json:"meaning"`
	Notes   *string  `json:"notes"`
	Caution []string `json:"caution"`
	FunFact *string  `json:"fun_fact"`
}

type GrammarReading struct {
	Kanji    string `json:"kanji"`
	Reading  string `json:"reading"`
	Position int    `json:"position"`
}

type GrammarPointWithStatus struct {
	GrammarPoint
	IsLearned bool `json:"is_learned"`
}

func (s *GrammarStore) ListGrammarPoints(userID int64) ([]GrammarPointWithStatus, error) {
	levels, err := s.GetGrammarLevelsForUser(userID)
	if err != nil {
		return nil, err
	}

	var grammarPoints []GrammarPointWithStatus

	query := s.DB.Table("grammar_points").
		Select(`
			grammar_points.id,
			grammar_points.key,
			grammar_points.base_form,
			grammar_points.level,
			grammar_points.structure,
			CASE WHEN progress.user_id IS NOT NULL THEN true ELSE false END as is_learned
		`).
		Joins(`
			LEFT JOIN progress ON progress.user_id = ? 
				AND progress.item_type = 'grammar' 
				AND progress.item_id = grammar_points.id
		`, userID).
		Where("grammar_points.level IN ?", levels).
		Order("CASE grammar_points.level WHEN 'N5' THEN 5 WHEN 'N4' THEN 4 WHEN 'N3' THEN 3 WHEN 'N2' THEN 2 WHEN 'N1' THEN 1 END DESC, grammar_points.key")

	err = query.Find(&grammarPoints).Error
	if err != nil {
		return nil, fmt.Errorf("failed to list grammar points: %w", err)
	}

	return grammarPoints, nil
}

func (s *GrammarStore) CheckGrammarLearnedStatus(userID int64, grammarID int64) (bool, error) {
	var count int64
	err := s.DB.Table("progress").
		Where("user_id = ? AND item_type = 'grammar' AND item_id = ?", userID, grammarID).
		Count(&count).Error

	if err != nil {
		return false, fmt.Errorf("failed to check grammar learned status: %w", err)
	}

	return count > 0, nil
}

func (s *GrammarStore) GetGrammarPointDetail(grammarID int64) (*GrammarPointDetail, error) {
	var gp GrammarPoint
	err := s.DB.Table("grammar_points").
		Select("id, key, base_form, level, structure").
		Where("id = ?", grammarID).
		First(&gp).Error

	if err != nil {
		return nil, fmt.Errorf("grammar point not found: %w", err)
	}

	var rows []GrammarExample
	err = s.DB.Table("grammar_examples").
		Select("id, japanese, english").
		Where("grammar_id = ?", grammarID).
		Order("id").
		Find(&rows).Error

	if err != nil {
		return nil, fmt.Errorf("failed to get examples: %w", err)
	}

	examples := make([]GrammarExample, 0, len(rows))
	relations := make([]GrammarRelation, 0)
	for _, row := range rows {
		label, related := strings.CutPrefix(row.Japanese, "[SYNONYM]")
		if !related {
			examples = append(examples, row)
			continue
		}
		pattern, description := strings.TrimSpace(label), row.English
		if pattern == "までに" && (gp.BaseForm == "Noun + まで" || gp.BaseForm == "Verb + まで") {
			description = "まで marks an endpoint (until). までに marks a deadline (by)."
		}
		relations = append(relations, GrammarRelation{ID: row.ID, Pattern: pattern, Description: description})
	}

	var details *GrammarDetails
	var detailRow struct {
		Meaning *string
		Notes   *string
		Caution *string
		FunFact *string
	}

	err = s.DB.Table("grammar_details").
		Select("meaning, notes, caution, fun_fact").
		Where("grammar_id = ?", grammarID).
		First(&detailRow).Error

	if err == nil {
		var caution []string
		if detailRow.Caution != nil && *detailRow.Caution != "" {
			if err := json.Unmarshal([]byte(*detailRow.Caution), &caution); err != nil {
				caution = []string{*detailRow.Caution}
			}
		}

		details = &GrammarDetails{
			Meaning: detailRow.Meaning,
			Notes:   detailRow.Notes,
			Caution: caution,
			FunFact: detailRow.FunFact,
		}
	}

	var readings []GrammarReading
	err = s.DB.Table("grammar_readings").
		Select("kanji, reading, position").
		Where("grammar_id = ?", grammarID).
		Order("position").
		Find(&readings).Error

	if err != nil {
		return nil, fmt.Errorf("failed to get readings: %w", err)
	}

	result := &GrammarPointDetail{
		GrammarPoint: gp,
		Examples:     examples,
		Relations:    relations,
		Details:      details,
		Readings:     readings,
	}

	return result, nil
}

type RecentGrammarProgress struct {
	GrammarPoint
	LastSeen   string `json:"last_seen"`
	CorrectCnt int    `json:"correct_cnt"`
	SeenCnt    int    `json:"seen_cnt"`
}

func (s *GrammarStore) GetRecentGrammarProgress(userID int64, limit int) ([]RecentGrammarProgress, error) {
	var results []RecentGrammarProgress

	err := s.DB.Table("progress").
		Select(`
			grammar_points.id,
			grammar_points.key,
			grammar_points.base_form,
			grammar_points.level,
			grammar_points.structure,
			progress.last_seen,
			progress.correct_cnt,
			progress.seen_cnt
		`).
		Joins("JOIN grammar_points ON progress.item_id = grammar_points.id").
		Where("progress.user_id = ? AND progress.item_type = 'grammar'", userID).
		Where("progress.last_seen IS NOT NULL").
		Order("progress.last_seen DESC").
		Limit(limit).
		Find(&results).Error

	if err != nil {
		return nil, fmt.Errorf("failed to get recent grammar progress: %w", err)
	}

	return results, nil
}

func (s *GrammarStore) MarkGrammarAsLearned(userID int64, grammarID int64) error {
	if userID <= 0 || grammarID <= 0 {
		return gorm.ErrInvalidData
	}

	var found bool
	err := s.DB.Raw(`
		WITH point AS (
			SELECT id FROM grammar_points WHERE id = ? FOR KEY SHARE
		), saved AS (
			INSERT INTO progress (user_id, item_type, item_id, last_seen)
			SELECT ?, 'grammar', id, CURRENT_TIMESTAMP FROM point
			ON CONFLICT (user_id, item_type, item_id) DO NOTHING
		)
		SELECT EXISTS (SELECT 1 FROM point)
	`, grammarID, userID).Scan(&found).Error
	if err != nil {
		return fmt.Errorf("failed to mark grammar as learned: %w", err)
	}
	if !found {
		return gorm.ErrRecordNotFound
	}
	return nil
}
