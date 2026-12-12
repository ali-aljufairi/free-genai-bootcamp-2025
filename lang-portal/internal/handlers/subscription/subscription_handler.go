package subscription

import (
	"time"

	"lang-portal/internal/services"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SubscriptionHandler struct {
	db    *gorm.DB
	plans *services.SubscriptionService
}

func NewSubscriptionHandler(db *gorm.DB, plans *services.SubscriptionService) *SubscriptionHandler {
	return &SubscriptionHandler{db: db, plans: plans}
}

func (h *SubscriptionHandler) ResolvePlan(c *fiber.Ctx) (string, error) {
	subject, _ := c.Locals("clerk_user_id").(string)
	claim, _ := c.Locals("clerk_plans").(string)
	return h.plans.Resolve(c.UserContext(), subject, claim)
}

func unavailable(c *fiber.Ctx) error {
	return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
		"error": "Unable to verify subscription", "code": "SUBSCRIPTION_UNAVAILABLE",
	})
}

func (h *SubscriptionHandler) GetPlan(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	plan, err := h.ResolvePlan(c)
	if err != nil {
		return unavailable(c)
	}
	return c.JSON(fiber.Map{"plan": plan})
}

func (h *SubscriptionHandler) RequirePaid(c *fiber.Ctx) error {
	plan, err := h.ResolvePlan(c)
	if err != nil {
		return unavailable(c)
	}
	if !services.IsPaidPlan(plan) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "An active Basic or Pro plan is required", "code": "PLAN_REQUIRED",
		})
	}
	c.Locals("subscription_plan", plan)
	return c.Next()
}

func (h *SubscriptionHandler) CheckCompanionStudyLimit(c *fiber.Ctx) error {
	return h.usage(c, true)
}

func (h *SubscriptionHandler) GetUsageCount(c *fiber.Ctx) error {
	return h.usage(c, false)
}

func (h *SubscriptionHandler) usage(c *fiber.Ctx, check bool) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	plan, err := h.ResolvePlan(c)
	if err != nil {
		return unavailable(c)
	}
	if check && plan == "pro" {
		return c.JSON(fiber.Map{"can_start": true, "reason": "unlimited", "plan": plan})
	}
	month := time.Now().UTC().Format("2006-01")
	var usage struct{ SessionCount int }
	if err := h.db.Table("companion_study_usage").Select("session_count").
		Where("user_id = ? AND month_year = ?", userID, month).Scan(&usage).Error; err != nil {
		return unavailable(c)
	}
	limit := 0
	switch plan {
	case "pro":
		limit = -1
	case "basic":
		limit = services.BasicCompanionLimit
	}
	remaining := max(0, limit-usage.SessionCount)
	if limit == -1 {
		remaining = -1
	}
	data := fiber.Map{"plan": plan, "session_count": usage.SessionCount, "limit": limit, "remaining": remaining}
	if check {
		data["can_start"] = remaining > 0
		data["reason"] = "usage_limit"
		if plan == "free" {
			data["plan"] = "none"
		}
	} else {
		data["month_year"] = month
	}
	return c.JSON(data)
}
