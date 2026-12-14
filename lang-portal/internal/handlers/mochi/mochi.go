package mochi

import (
	"bytes"
	"encoding/json"
	"io"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type item struct {
	ID     string `json:"id"`
	Slot   string `json:"slot"`
	Points int64  `json:"points"`
}

var catalog = []item{
	{"sakura", "headwear", 0},
	{"captain", "headwear", 20},
	{"crown", "headwear", 100},
	{"bow", "neckwear", 5},
	{"scarf", "neckwear", 40},
	{"headphones", "neckwear", 70},
}

type outfit struct {
	Headwear string `json:"headwear"`
	Neckwear string `json:"neckwear"`
}

type profile struct {
	Points   int64  `json:"points"`
	Headwear string `json:"headwear"`
	Neckwear string `json:"neckwear"`
	Items    []item `json:"items" gorm:"-"`
}

func threshold(slot, id string) int64 {
	if id == "none" {
		return 0
	}
	for _, choice := range catalog {
		if choice.Slot == slot && choice.ID == id {
			return choice.Points
		}
	}
	return -1
}

type Handler struct {
	db *gorm.DB
}

func New(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

const earned = `WITH earned AS (
	SELECT COALESCE(SUM(points), 0) AS points FROM mochi_rewards WHERE user_id = ?
)`

func (h *Handler) Get(c *fiber.Ctx) error {
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	var result profile
	err := h.db.WithContext(c.UserContext()).Raw(earned+`
		SELECT points, COALESCE(headwear, 'none') AS headwear, COALESCE(neckwear, 'none') AS neckwear
		FROM earned LEFT JOIN mochi_outfits ON user_id = ?
	`, userID, userID).Scan(&result).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Could not load Mochi"})
	}
	result.Items = catalog
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(result)
}

func (h *Handler) Put(c *fiber.Ctx) error {
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	var input outfit
	decoder := json.NewDecoder(bytes.NewReader(c.Body()))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&input) != nil || decoder.Decode(new(any)) != io.EOF {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Send only headwear and neckwear"})
	}
	head, neck := threshold("headwear", input.Headwear), threshold("neckwear", input.Neckwear)
	if head < 0 || neck < 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Unknown Mochi accessory"})
	}
	var result profile
	update := h.db.WithContext(c.UserContext()).Raw(earned+`, saved AS (
		INSERT INTO mochi_outfits (user_id, headwear, neckwear)
		SELECT ?, ?, ? FROM earned WHERE points >= ?
		ON CONFLICT (user_id) DO UPDATE
			SET headwear = EXCLUDED.headwear, neckwear = EXCLUDED.neckwear
		RETURNING headwear, neckwear
	)
	SELECT points, headwear, neckwear FROM saved CROSS JOIN earned
	`, userID, userID, input.Headwear, input.Neckwear, max(head, neck)).Scan(&result)
	if update.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Could not save Mochi"})
	}
	if update.RowsAffected == 0 {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "Earn more points to unlock this accessory"})
	}
	result.Items = catalog
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(result)
}
