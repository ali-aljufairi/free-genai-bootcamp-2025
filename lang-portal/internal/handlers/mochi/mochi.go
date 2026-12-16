package mochi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"slices"

	"github.com/gofiber/fiber/v2"
	"github.com/lib/pq"
	"gorm.io/gorm"
)

type accessory struct {
	ID     string `json:"id"`
	Slot   string `json:"slot"`
	Points int64  `json:"points"`
	Kind   string `json:"kind"`
}

var catalog = []accessory{
	{"sakura", "headwear", 0, "milestone"},
	{"captain", "headwear", 20, "milestone"},
	{"crown", "headwear", 100, "milestone"},
	{"bow", "neckwear", 5, "milestone"},
	{"scarf", "neckwear", 40, "milestone"},
	{"headphones", "neckwear", 70, "milestone"},
	{"sprout", "headwear", 12, "shop"},
	{"riceball", "headwear", 25, "shop"},
	{"beret", "headwear", 45, "shop"},
	{"chef", "headwear", 60, "shop"},
	{"frog", "headwear", 85, "shop"},
	{"straw", "headwear", 110, "shop"},
	{"wizard", "headwear", 180, "shop"},
	{"fox", "headwear", 250, "shop"},
	{"bandana", "neckwear", 15, "shop"},
	{"sailor", "neckwear", 35, "shop"},
	{"camera", "neckwear", 65, "shop"},
	{"lucky", "neckwear", 95, "shop"},
	{"cape", "neckwear", 145, "shop"},
	{"wings", "neckwear", 220, "shop"},
	{"chick", "friend", 30, "shop"},
	{"teru", "friend", 55, "shop"},
	{"fish", "friend", 80, "shop"},
	{"bunny", "friend", 125, "shop"},
	{"firefly", "friend", 170, "shop"},
	{"dragon", "friend", 320, "shop"},
	{"fuji", "scene", 25, "shop"},
	{"sakura_river", "scene", 55, "shop"},
	{"bamboo", "scene", 80, "shop"},
	{"lanterns", "scene", 115, "shop"},
	{"seaside", "scene", 155, "shop"},
	{"star_festival", "scene", 220, "shop"},
}

type item struct {
	accessory
	Owned bool `json:"owned"`
}

type profile struct {
	Points         int64  `json:"points"`
	LifetimePoints int64  `json:"lifetime_points"`
	Headwear       string `json:"headwear"`
	Neckwear       string `json:"neckwear"`
	Friend         string `json:"friend"`
	Scene          string `json:"scene"`
	Items          []item `json:"items"`
}

func (p *profile) find(id string) *item {
	for i := range p.Items {
		if p.Items[i].ID == id {
			return &p.Items[i]
		}
	}
	return nil
}

func (p *profile) load(db *gorm.DB, userID int64) error {
	var purchased pq.StringArray
	var spent int64
	err := db.Raw(`
		SELECT COALESCE((SELECT SUM(points) FROM mochi_rewards WHERE user_id = u.id), 0),
			COALESCE((SELECT SUM(points) FROM mochi_purchases WHERE user_id = u.id), 0),
			ARRAY(SELECT item_id FROM mochi_purchases WHERE user_id = u.id),
			COALESCE(o.headwear, 'none'), COALESCE(o.neckwear, 'none'), COALESCE(o.friend, 'none'), COALESCE(o.scene, 'none')
		FROM users u LEFT JOIN mochi_outfits o ON o.user_id = u.id WHERE u.id = ?
	`, userID).Row().Scan(&p.LifetimePoints, &spent, &purchased, &p.Headwear, &p.Neckwear, &p.Friend, &p.Scene)
	if err != nil {
		return err
	}
	p.Points = p.LifetimePoints - spent
	p.Items = make([]item, len(catalog))
	for i, choice := range catalog {
		owned := choice.Kind == "milestone" && choice.Points <= p.LifetimePoints ||
			choice.Kind == "shop" && slices.Contains(purchased, choice.ID)
		p.Items[i] = item{accessory: choice, Owned: owned}
	}
	return nil
}

type Handler struct {
	db *gorm.DB
}

func New(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

func decode(body []byte, input any) bool {
	decoder := json.NewDecoder(bytes.NewReader(body))
	decoder.DisallowUnknownFields()
	return len(body) <= 512 && decoder.Decode(input) == nil && decoder.Decode(new(any)) == io.EOF
}

func (h *Handler) respond(c *fiber.Ctx, change func(*gorm.DB, int64, *profile) error) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	db := h.db.WithContext(c.UserContext())
	var result profile
	var err error
	if change == nil {
		err = result.load(db, userID)
	} else {
		err = db.Transaction(func(tx *gorm.DB) error {
			var owner int64
			if err := tx.Raw("SELECT id FROM users WHERE id = ? FOR NO KEY UPDATE", userID).Row().Scan(&owner); err != nil {
				return err
			}
			if err := result.load(tx, owner); err != nil {
				return err
			}
			return change(tx, owner, &result)
		})
	}
	var problem *fiber.Error
	if errors.As(err, &problem) {
		return c.Status(problem.Code).JSON(fiber.Map{"error": problem.Message})
	}
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Could not load or update Mochi"})
	}
	return c.JSON(result)
}

func (h *Handler) Get(c *fiber.Ctx) error {
	return h.respond(c, nil)
}

func (h *Handler) Put(c *fiber.Ctx) error {
	var input struct {
		Headwear string  `json:"headwear"`
		Neckwear string  `json:"neckwear"`
		Friend   *string `json:"friend"`
		Scene    *string `json:"scene"`
	}
	if !decode(c.Body(), &input) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Send only headwear, neckwear, friend and scene"})
	}
	return h.respond(c, func(tx *gorm.DB, owner int64, p *profile) error {
		p.Headwear, p.Neckwear = input.Headwear, input.Neckwear
		if input.Friend != nil {
			p.Friend = *input.Friend
		}
		if input.Scene != nil {
			p.Scene = *input.Scene
		}
		locked := false
		for slot, id := range map[string]string{"headwear": p.Headwear, "neckwear": p.Neckwear, "friend": p.Friend, "scene": p.Scene} {
			if id == "none" {
				continue
			}
			choice := p.find(id)
			if choice == nil || choice.Slot != slot {
				return fiber.NewError(fiber.StatusBadRequest, "Unknown Mochi accessory")
			}
			locked = locked || !choice.Owned
		}
		if locked {
			return fiber.NewError(fiber.StatusForbidden, "Unlock this accessory before equipping it")
		}
		return tx.Exec(`
			INSERT INTO mochi_outfits (user_id, headwear, neckwear, friend, scene) VALUES (?, ?, ?, ?, ?)
			ON CONFLICT (user_id) DO UPDATE SET
				headwear = EXCLUDED.headwear, neckwear = EXCLUDED.neckwear, friend = EXCLUDED.friend, scene = EXCLUDED.scene
		`, owner, p.Headwear, p.Neckwear, p.Friend, p.Scene).Error
	})
}

func (h *Handler) Purchase(c *fiber.Ctx) error {
	var input struct {
		ItemID string `json:"item_id"`
	}
	if !decode(c.Body(), &input) || input.ItemID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Send only the item ID"})
	}
	return h.respond(c, func(tx *gorm.DB, owner int64, p *profile) error {
		choice := p.find(input.ItemID)
		if choice == nil || choice.Kind != "shop" {
			return fiber.NewError(fiber.StatusBadRequest, "Choose an item from the Mochi shop")
		}
		if choice.Owned {
			return nil
		}
		if choice.Points > p.Points {
			return fiber.NewError(fiber.StatusConflict, "Earn more points to buy this item")
		}
		if err := tx.Exec("INSERT INTO mochi_purchases (user_id, item_id, points) VALUES (?, ?, ?)",
			owner, choice.ID, choice.Points).Error; err != nil {
			return err
		}
		p.Points -= choice.Points
		choice.Owned = true
		return nil
	})
}
