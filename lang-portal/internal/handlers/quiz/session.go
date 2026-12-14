package quiz

import (
	"cmp"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	errAnswers  = errors.New("Submit one valid choice for each question in this quiz")
	errLegacy   = errors.New("This quiz has no saved questions. Start a new quiz to continue")
	errConflict = errors.New("This quiz was already completed with different answers")
)

func start(db *gorm.DB, kind Kind, userID int64, config Config) (*Session, error) {
	picks, err := questions(db, kind, userID, config)
	if err != nil {
		return nil, err
	}
	s := &Session{UserID: userID, Config: config, Questions: picks, StartedAt: time.Now().UTC(), Total: len(picks)}
	if s.Total == 0 {
		return s, nil
	}
	notes, err := json.Marshal(map[string]any{
		"kind":           kind,
		kind.configKey(): config,
		"questions":      picks,
		"question_count": len(picks),
	})
	if err != nil {
		return nil, err
	}
	err = db.Raw(`INSERT INTO enhanced_study_sessions (user_id, session_type, notes, started_at)
        VALUES (?, ?, ?, ?) RETURNING id`, userID, kind.sessionType(), string(notes), s.StartedAt).Scan(&s.ID).Error
	if err != nil {
		return nil, err
	}
	return s, nil
}

func grade(kind Kind, questions []Question, submission Submission, duration time.Duration) (*Result, error) {
	if len(questions) == 0 || len(questions) != len(submission.Answers) {
		return nil, errAnswers
	}
	byID := make(map[int64]int, len(questions))
	for _, a := range submission.Answers {
		_, exists := byID[a.QuestionID]
		if exists || a.QuestionID <= 0 || a.Answer == nil {
			return nil, errAnswers
		}
		byID[a.QuestionID] = *a.Answer
	}
	r := &Result{
		SessionID: submission.SessionID, Total: len(questions),
		Duration: max(0, int(duration.Seconds())), Results: make([]QuestionResult, 0, len(questions)),
	}
	for _, q := range questions {
		choice, found := byID[q.ID]
		if !found || choice < 0 || choice >= len(q.Answers) {
			return nil, errAnswers
		}
		delete(byID, q.ID)
		if q.CorrectIndex < 0 || q.CorrectIndex >= len(q.Answers) {
			return nil, errLegacy
		}
		correct := choice == q.CorrectIndex
		if correct {
			r.CorrectCount++
		}
		r.Results = append(r.Results, QuestionResult{
			QuestionID: q.ID, ItemID: q.ID, ItemType: kind,
			UserAnswer: choice, CorrectIndex: q.CorrectIndex, IsCorrect: correct,
		})
	}
	r.Score = r.CorrectCount
	r.WrongCount = r.Total - r.CorrectCount
	r.Percentage = 100 * float64(r.Score) / float64(r.Total)
	return r, nil
}

func sessions(db *gorm.DB, kind Kind, userID int64) *gorm.DB {
	return db.Table("enhanced_study_sessions").
		Where("user_id = ? AND session_type IN ('jlpt_practice', 'vocabulary_review', ?)", userID, kind.sessionType()).
		Where("notes -> CAST(? AS text) IS NOT NULL", kind.configKey())
}

func submit(db *gorm.DB, kind Kind, userID int64, submission Submission) (*Result, error) {
	var result *Result
	err := db.Transaction(func(tx *gorm.DB) error {
		var row struct {
			Notes     string
			StartedAt time.Time
			EndedAt   *time.Time
		}
		err := sessions(tx, kind, userID).Select("notes,started_at,ended_at").
			Where("id = ?", submission.SessionID).
			Clauses(clause.Locking{Strength: "UPDATE"}).Take(&row).Error
		if err != nil {
			return err
		}

		var snapshot struct {
			Kind      Kind       `json:"kind"`
			Questions []Question `json:"questions"`
			Result    *Result    `json:"result"`
		}
		if err = json.Unmarshal([]byte(row.Notes), &snapshot); err != nil {
			return err
		}
		if snapshot.Kind != kind || len(snapshot.Questions) == 0 {
			return errLegacy
		}

		endedAt := time.Now().UTC()
		graded, err := grade(kind, snapshot.Questions, submission, endedAt.Sub(row.StartedAt))
		if row.EndedAt != nil {
			if err != nil || snapshot.Result == nil || !slices.Equal(graded.Results, snapshot.Result.Results) {
				return errConflict
			}
			result = snapshot.Result
			return nil
		}
		if err != nil {
			return err
		}
		writes := slices.Clone(graded.Results)
		slices.SortFunc(writes, func(a, b QuestionResult) int { return cmp.Compare(a.ItemID, b.ItemID) })
		for _, answer := range writes {
			if err = tx.Exec("SELECT update_srs_progress(?, ?, ?, ?)", userID, kind.progressType(), answer.ItemID, answer.IsCorrect).Error; err != nil {
				return err
			}
		}
		if kind == Clips {
			// Use the original dictionary ID even if the dictionary or the clip has since changed.
			// Keep a consistent lock order across concurrent quiz submissions.
			var words []QuestionResult
			for i, q := range snapshot.Questions {
				if q.WordID > 0 && wordMode(q.QuestionType) {
					result := graded.Results[i]
					result.ItemID = q.WordID
					words = append(words, result)
				}
			}
			slices.SortStableFunc(words, func(a, b QuestionResult) int { return cmp.Compare(a.ItemID, b.ItemID) })
			for _, word := range words {
				if err = tx.Exec("SELECT update_srs_progress(?, 'word', ?, ?)", userID, word.ItemID, word.IsCorrect).Error; err != nil {
					return err
				}
			}
		}
		encoded, err := json.Marshal(graded)
		if err != nil {
			return err
		}
		saved := sessions(tx, kind, userID).Where("id = ? AND ended_at IS NULL", submission.SessionID).
			Updates(map[string]any{
				"ended_at":                 endedAt,
				"duration_minutes":         graded.Duration / 60,
				"jlpt_questions_attempted": graded.Total,
				"total_correct":            graded.CorrectCount,
				"total_incorrect":          graded.WrongCount,
				"notes":                    gorm.Expr("jsonb_set(notes, '{result}', CAST(? AS jsonb))", string(encoded)),
			})
		if saved.Error != nil {
			return saved.Error
		}
		if saved.RowsAffected != 1 {
			return errConflict
		}
		result = graded
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}

func history(db *gorm.DB, kind Kind, userID int64, limit, offset int) ([]Session, int64, error) {
	var total int64
	if err := sessions(db, kind, userID).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var rows []struct {
		ID             int64
		Config         string
		StartedAt      time.Time
		EndedAt        *time.Time
		TotalCorrect   int
		TotalIncorrect int
	}
	err := sessions(db, kind, userID).
		Select("id, notes -> CAST(? AS text) AS config, started_at, ended_at, total_correct, total_incorrect", kind.configKey()).
		Order("started_at DESC, id DESC").Limit(limit).Offset(offset).Find(&rows).Error
	if err != nil {
		return nil, 0, err
	}
	out := make([]Session, 0, len(rows))
	for _, row := range rows {
		session := Session{ID: row.ID, UserID: userID, StartedAt: row.StartedAt, EndedAt: row.EndedAt, Questions: []Question{}}
		if err = json.Unmarshal([]byte(row.Config), &session.Config); err != nil {
			return nil, 0, err
		}
		session.Total = row.TotalCorrect + row.TotalIncorrect
		if row.EndedAt != nil {
			session.Score = &row.TotalCorrect
		}
		out = append(out, session)
	}
	return out, total, nil
}
