package speech

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"
)

type Session struct {
	UserID          int64
	ClientID        string
	Kind            string
	Notes           any
	StartedAt       time.Time
	EndedAt         time.Time
	DurationMinutes *int
}

var errSessionConflict = errors.New("This session was already saved with different details")

func (s Session) Save(c *fiber.Ctx, db *gorm.DB, reserve func(*gorm.DB) error) error {
	if strings.TrimSpace(s.ClientID) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Session ID is required"})
	}

	payload, err := json.Marshal(s.Notes)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Could not encode session"})
	}
	notes := string(payload)
	var id int64
	err = db.WithContext(c.UserContext()).Session(&gorm.Session{Logger: logger.Discard}).Transaction(func(tx *gorm.DB) error {
		var owner struct{ ID int64 }
		if err := tx.Table("users").Select("id").Where("id = ?", s.UserID).
			Clauses(clause.Locking{Strength: "NO KEY UPDATE"}).Take(&owner).Error; err != nil {
			return err
		}

		var same bool
		err := tx.Raw(`
			SELECT id, notes = ? FROM enhanced_study_sessions
			WHERE user_id = ? AND session_type = ? AND notes ->> 'session_id' = ?
			ORDER BY id LIMIT 1
		`, notes, owner.ID, s.Kind, s.ClientID).Row().Scan(&id, &same)
		if err == nil {
			if !same {
				return errSessionConflict
			}
			return nil
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return err
		}

		if reserve != nil {
			if err := reserve(tx); err != nil {
				return err
			}
		}
		return tx.Raw(`
			INSERT INTO enhanced_study_sessions
			(user_id, session_type, notes, started_at, ended_at, duration_minutes, created_at)
			VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) RETURNING id
		`, owner.ID, s.Kind, notes, s.StartedAt, s.EndedAt, s.DurationMinutes).Row().Scan(&id)
	})
	if errors.Is(err, errSessionConflict) {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error(), "code": "SESSION_CONFLICT"})
	}
	if err != nil {
		return err
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"id": id, "session_id": s.ClientID, "success": true})
}
