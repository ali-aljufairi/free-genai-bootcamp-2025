package trial

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type Handler struct {
	db             *gorm.DB
	resolveBilling func(context.Context, string, string) (string, error)
}

func New(db *gorm.DB, resolveBilling func(context.Context, string, string) (string, error)) *Handler {
	return &Handler{db: db, resolveBilling: resolveBilling}
}

var (
	errUsed        = errors.New("this account has already used a trial")
	errPaid        = errors.New("this account already has a paid plan")
	errUnavailable = errors.New("cannot verify trial eligibility")
)

const available = "redeemed_at IS NULL AND (redeem_by IS NULL OR redeem_by > statement_timestamp())"

func claim(db *gorm.DB, id int64, subject string, hash []byte) (time.Time, error) {
	var end time.Time
	err := db.Transaction(func(tx *gorm.DB) error {
		var owner int64
		if err := tx.Raw("SELECT id FROM users WHERE id = ? AND clerk_id = ? FOR UPDATE", id, subject).
			Row().Scan(&owner); err != nil {
			return err
		}
		var retry bool
		err := tx.Raw(`SELECT code_hash = ? AND expires_at > statement_timestamp(), expires_at
			FROM trial_codes WHERE user_id = ?`, hash, owner).Row().Scan(&retry, &end)
		if err == nil {
			if retry {
				return nil
			}
			return errUsed
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		err = tx.Raw(`UPDATE trial_codes SET user_id = ?, redeemed_at = statement_timestamp()
			WHERE code_hash = ? AND `+available+` RETURNING expires_at`, owner, hash).Row().Scan(&end)
		if errors.Is(err, sql.ErrNoRows) {
			return errInvalid
		}
		return err
	})
	return end, err
}

func (h *Handler) redeem(ctx context.Context, id int64, subject, plans string, hash []byte) (time.Time, error) {
	db := h.db.WithContext(ctx)
	var end sql.NullTime
	var active, owner bool
	err := db.Raw(`SELECT expires_at, COALESCE(expires_at > statement_timestamp(), FALSE),
		EXISTS (SELECT FROM users WHERE id = ? AND clerk_id = ?)
		FROM trial_codes WHERE code_hash = ? AND (user_id = ? OR (`+available+`))`,
		id, subject, hash, id).Row().Scan(&end, &active, &owner)
	if errors.Is(err, sql.ErrNoRows) {
		return time.Time{}, errInvalid
	}
	if err != nil || !owner {
		return time.Time{}, errUnavailable
	}
	if end.Valid {
		if active {
			return end.Time, nil
		}
		return time.Time{}, errUsed
	}
	plan, err := h.resolveBilling(ctx, subject, plans)
	if err != nil {
		return time.Time{}, errUnavailable
	}
	switch plan {
	case "basic", "pro":
		return time.Time{}, errPaid
	case "free":
		return claim(db, id, subject, hash)
	default:
		return time.Time{}, errUnavailable
	}
}

func (h *Handler) Redeem(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	id, _ := c.Locals("user_id").(int64)
	subject, _ := c.Locals("clerk_user_id").(string)
	if id <= 0 || subject == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	invalid := func() error {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"code": "TRIAL_INVALID", "error": "This trial code is invalid or no longer available."})
	}
	var input struct {
		Code string `json:"code"`
	}
	body := c.Body()
	decoder := json.NewDecoder(bytes.NewReader(body))
	decoder.DisallowUnknownFields()
	if len(body) > 512 || decoder.Decode(&input) != nil || decoder.Decode(new(any)) != io.EOF {
		return invalid()
	}
	hash, err := CodeHash(input.Code)
	if err != nil {
		return invalid()
	}
	claimPlans, _ := c.Locals("clerk_plans").(string)
	end, err := h.redeem(c.UserContext(), id, subject, claimPlans, hash)
	switch {
	case errors.Is(err, errInvalid):
		return invalid()
	case errors.Is(err, errUsed):
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"code": "TRIAL_USED", "error": "This account has already used a trial."})
	case errors.Is(err, errPaid):
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"code": "PLAN_ACTIVE", "error": "Your account already has a paid plan."})
	case err != nil:
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"code": "SUBSCRIPTION_UNAVAILABLE", "error": "Unable to verify your trial. Please try again."})
	}
	return c.JSON(fiber.Map{"plan": "pro", "trial_ends_at": end.UTC()})
}
