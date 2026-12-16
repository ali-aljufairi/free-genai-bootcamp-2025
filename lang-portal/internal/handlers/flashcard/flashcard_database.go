package flashcard

import (
	"cmp"
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	errInvalidAnswers  = errors.New("Submit one valid choice for every card in this session")
	errSessionConflict = errors.New("This flashcard session was already completed with different answers")
	errInvalidSnapshot = errors.New("This session has no usable saved cards. Start a new flashcard session")
)

type flashcardSnapshot struct {
	Config    FlashcardConfig  `json:"flashcard_config"`
	CardCount int              `json:"card_count"`
	Cards     []Flashcard      `json:"cards"`
	Seed      int64            `json:"seed,omitempty"`
	Result    *FlashcardResult `json:"result,omitempty"`
}

func (h *FlashcardHandler) createFlashcardSession(session *FlashcardSession) error {
	if len(session.Cards) == 0 {
		return nil
	}
	for i := range session.Cards {
		session.Cards[i].ID = int64(i + 1)
	}
	notes, err := json.Marshal(flashcardSnapshot{
		Config: session.Config, CardCount: len(session.Cards), Cards: session.Cards,
	})
	if err != nil {
		return err
	}
	sessionType := "vocabulary_review"
	if session.Config.FlashcardType == FlashcardTypeKanji {
		sessionType = "kanji_study"
	}
	return h.db.Raw(`
		INSERT INTO enhanced_study_sessions (user_id, session_type, notes, started_at)
		VALUES (?, ?, ?, ?) RETURNING id
	`, session.UserID, sessionType, string(notes), session.StartedAt).Scan(&session.ID).Error
}

func flashcardSessions(db *gorm.DB, userID int64) *gorm.DB {
	return db.Table("enhanced_study_sessions").Where("user_id = ?", userID).
		Where(`((session_type = 'vocabulary_review' AND notes -> 'flashcard_config' ->> 'flashcard_type' = 'word')
			OR (session_type = 'kanji_study' AND notes -> 'flashcard_config' ->> 'flashcard_type' = 'kanji'))`)
}

type storedSession struct {
	Notes     string
	StartedAt time.Time
	EndedAt   *time.Time
}

func getFlashcardSession(tx *gorm.DB, sessionID, userID int64) (*storedSession, *flashcardSnapshot, error) {
	var row storedSession
	err := flashcardSessions(tx, userID).Where("id = ?", sessionID).
		Select("notes, started_at, ended_at").
		Clauses(clause.Locking{Strength: "UPDATE"}).Take(&row).Error
	if err != nil {
		return nil, nil, err
	}
	var snapshot flashcardSnapshot
	if err := json.Unmarshal([]byte(row.Notes), &snapshot); err != nil ||
		len(snapshot.Cards) == 0 || len(snapshot.Cards) > 100 || len(snapshot.Cards) != snapshot.CardCount {
		return nil, nil, errInvalidSnapshot
	}
	if snapshot.Seed != 0 && snapshot.Cards[0].ID == 0 {
		for i := range snapshot.Cards {
			if snapshot.Cards[i].ID != 0 {
				return nil, nil, errInvalidSnapshot
			}
			snapshot.Cards[i].ID = int64(i + 1)
		}
	}
	return &row, &snapshot, nil
}

func (h *FlashcardHandler) submitFlashcardSession(userID int64, submission FlashcardSubmission) (*FlashcardResult, error) {
	var result *FlashcardResult
	err := h.db.Transaction(func(tx *gorm.DB) error {
		row, snapshot, err := getFlashcardSession(tx, submission.SessionID, userID)
		if err != nil {
			return err
		}
		graded, err := gradeFlashcards(snapshot, submission)
		if row.EndedAt != nil || snapshot.Result != nil {
			if err != nil || row.EndedAt == nil || snapshot.Result == nil ||
				!slices.Equal(snapshot.Result.Results, graded.Results) {
				return errSessionConflict
			}
			result = snapshot.Result
			return nil
		}
		if err != nil {
			return err
		}

		writes := slices.Clone(graded.Results)
		slices.SortFunc(writes, func(a, b CardResult) int { return cmp.Compare(a.ItemID, b.ItemID) })
		for _, answer := range writes {
			if err := tx.Exec("SELECT update_srs_progress(?, ?, ?, ?)",
				userID, answer.ItemType, answer.ItemID, answer.IsCorrect).Error; err != nil {
				return err
			}
		}

		endedAt := time.Now().UTC()
		graded.Duration = max(0, int(endedAt.Sub(row.StartedAt).Seconds()))
		snapshot.Result = graded
		notes, err := json.Marshal(snapshot)
		if err != nil {
			return err
		}
		reviewed := "vocabulary_reviewed"
		if snapshot.Config.FlashcardType == FlashcardTypeKanji {
			reviewed = "kanji_reviewed"
		}
		saved := flashcardSessions(tx, userID).Where("id = ? AND ended_at IS NULL", submission.SessionID).
			Updates(map[string]any{
				"ended_at": endedAt, "duration_minutes": graded.Duration / 60,
				"total_correct": graded.CorrectCount, "total_incorrect": graded.WrongCount,
				reviewed: graded.Total, "notes": string(notes),
			})
		if saved.Error != nil {
			return saved.Error
		}
		if saved.RowsAffected != 1 {
			return errSessionConflict
		}
		result = graded
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}

func (h *FlashcardHandler) getFlashcardHistory(userID int64, limit, offset int) ([]FlashcardSession, int64, error) {
	var total int64
	if err := flashcardSessions(h.db, userID).Count(&total).Error; err != nil {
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
	err := flashcardSessions(h.db, userID).
		Select("id, notes -> 'flashcard_config' AS config, started_at, ended_at, total_correct, total_incorrect").
		Order("started_at DESC, id DESC").Limit(limit).Offset(offset).Find(&rows).Error
	if err != nil {
		return nil, 0, err
	}
	sessions := make([]FlashcardSession, 0, len(rows))
	for _, row := range rows {
		session := FlashcardSession{
			ID: row.ID, UserID: userID, StartedAt: row.StartedAt, EndedAt: row.EndedAt,
			Total: row.TotalCorrect + row.TotalIncorrect, Cards: []Flashcard{},
		}
		if err := json.Unmarshal([]byte(row.Config), &session.Config); err != nil {
			return nil, 0, err
		}
		if row.EndedAt != nil {
			session.Score = &row.TotalCorrect
		}
		sessions = append(sessions, session)
	}
	return sessions, total, nil
}

type courseUnit struct {
	ID        int    `json:"id"`
	Name      string `json:"name"`
	Path      string `json:"path"`
	Completed bool   `json:"completed"`
}

func (h *FlashcardHandler) getCourseUnits(userID int64, courseID int) ([]courseUnit, error) {
	units := make([]courseUnit, 0)
	err := h.db.Raw(`
		WITH attempts AS (
			SELECT notes -> 'flashcard_config' ->> 'unit_id' AS unit_id,
				CAST(notes -> 'flashcard_config' ->> 'required_correct_count' AS BIGINT) AS threshold,
				ROW_NUMBER() OVER (
					PARTITION BY notes -> 'flashcard_config' ->> 'unit_id' ORDER BY ended_at DESC, id DESC
				) AS recency
			FROM enhanced_study_sessions
			WHERE user_id = ? AND session_type = 'vocabulary_review' AND ended_at IS NOT NULL
				AND notes -> 'flashcard_config' ->> 'flashcard_type' = 'word'
				AND notes -> 'flashcard_config' ->> 'content_source' = 'unit'
				AND notes -> 'flashcard_config' ->> 'course_id' = CAST(? AS TEXT)
		)
		SELECT u.id, u.title AS name, u.path,
			MIN(COALESCE(p.correct_cnt, 0)) >= COALESCE(a.threshold, 3) AS completed
		FROM units u
		LEFT JOIN attempts a ON a.unit_id = CAST(u.id AS TEXT) AND a.recency = 1
		LEFT JOIN unit_items ui ON ui.unit_id = u.id AND ui.item_type = 'word'
		LEFT JOIN progress p ON p.user_id = ? AND p.item_type = 'word' AND p.item_id = ui.item_id
		WHERE u.course_id = ?
		GROUP BY u.id, u.title, u.path, a.threshold
        ORDER BY u.path, u.id
	`, userID, strconv.Itoa(courseID), userID, courseID).Scan(&units).Error
	// Keep non-numbered sections in their original path positions.
	type numbered struct {
		unit   courseUnit
		number int
	}
	var positions []int
	var ordered []numbered
	for i, u := range units {
		parts := strings.Fields(u.Name)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Unit") {
			continue
		}
		if n, e := strconv.Atoi(parts[1]); e == nil && n >= 0 {
			positions = append(positions, i)
			ordered = append(ordered, numbered{u, n})
		}
	}
	slices.SortStableFunc(ordered, func(a, b numbered) int { return cmp.Compare(a.number, b.number) })
	for i, pos := range positions {
		units[pos] = ordered[i].unit
	}
	return units, err
}
