package user

import (
	"errors"
	"lang-portal/internal/database/models"
	"lang-portal/internal/services"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata"
	"unicode/utf8"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type UserHandler struct {
	DB                  *gorm.DB
	subscriptionService *services.SubscriptionService
}

func NewUserHandler(db *gorm.DB, plans *services.SubscriptionService) *UserHandler {
	return &UserHandler{DB: db, subscriptionService: plans}
}

func (h *UserHandler) GetMe(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var profile models.UserProfile

	if err := h.DB.First(&profile.User, userID).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "User not found"})
	}

	if err := h.loadSettings(userID, &profile.Settings); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get user settings"})
	}

	if c.Query("view") == "dashboard" {
		c.Set(fiber.HeaderCacheControl, "private, no-store")
		return c.JSON(fiber.Map{
			"user":     fiber.Map{"display_name": profile.User.DisplayName},
			"settings": profile.Settings,
		})
	}

	if err := h.DB.Table("user_roles").
		Select("user_roles.user_id, user_roles.role_id, roles.role_name").
		Joins("JOIN roles ON user_roles.role_id = roles.id").
		Where("user_roles.user_id = ?", userID).
		Scan(&profile.Roles).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to get user roles"})
	}

	subject, _ := c.Locals("clerk_user_id").(string)
	claim, _ := c.Locals("clerk_plans").(string)
	details, err := h.subscriptionService.Resolve(c.UserContext(), userID, subject, claim)
	if err == nil && services.IsPaidPlan(details.Plan) {
		profile.Subscription = &models.Subscription{UserID: userID, Status: "active"}
	}

	return c.JSON(profile)
}

func (h *UserHandler) UpdateMe(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	var req struct {
		DisplayName string `json:"display_name"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}
	name := strings.TrimSpace(req.DisplayName)
	if name == "" || utf8.RuneCountInString(name) > 100 || strings.ContainsRune(name, 0) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Display name must be between 1 and 100 characters"})
	}

	var user models.User
	result := h.DB.Model(&user).Clauses(clause.Returning{}).Where("id = ?", userID).Update("display_name", name)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update display name"})
	}
	if result.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "User not found"})
	}
	return c.JSON(user)
}

func settingsOwner(c *fiber.Ctx) (int64, *fiber.Error) {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return 0, fiber.ErrUnauthorized
	}
	if c.Params("id") != "me" {
		requested, err := strconv.ParseInt(c.Params("id"), 10, 64)
		if err != nil || requested <= 0 {
			return 0, fiber.NewError(fiber.StatusBadRequest, "Invalid user ID")
		}
		if requested != userID {
			return 0, fiber.ErrForbidden
		}
	}
	return userID, nil
}

func (h *UserHandler) loadSettings(userID int64, settings *models.UserSettings) error {
	err := h.DB.Where("user_id = ?", userID).First(settings).Error
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	defaults := models.UserSettings{UserID: userID}
	if err := h.DB.Clauses(clause.OnConflict{DoNothing: true}).Create(&defaults).Error; err != nil {
		return err
	}
	return h.DB.Where("user_id = ?", userID).First(settings).Error
}

func (h *UserHandler) GetUserSettings(c *fiber.Ctx) error {
	userID, problem := settingsOwner(c)
	if problem != nil {
		return c.Status(problem.Code).JSON(fiber.Map{"error": problem.Message})
	}
	var settings models.UserSettings
	if err := h.loadSettings(userID, &settings); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get user settings"})
	}
	return c.JSON(settings)
}

func (h *UserHandler) UpdateUserSettings(c *fiber.Ctx) error {
	userID, problem := settingsOwner(c)
	if problem != nil {
		return c.Status(problem.Code).JSON(fiber.Map{"error": problem.Message})
	}
	var req models.UpdateUserSettingsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
	}

	updates := make(map[string]interface{})
	if req.HideEnglish != nil {
		updates["hide_english"] = *req.HideEnglish
	}
	if req.SRSResetAt != nil {
		updates["srs_reset_at"] = *req.SRSResetAt
	}
	if req.UILanguage != nil {
		if *req.UILanguage != "en" && *req.UILanguage != "ja" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Choose English or Japanese"})
		}
		updates["ui_language"] = *req.UILanguage
	}
	if req.Timezone != nil {
		zone := *req.Timezone
		if zone == "" || zone == "Local" || len(zone) > 100 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid time zone"})
		}
		if _, err := time.LoadLocation(zone); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid time zone"})
		}
		updates["timezone"] = zone
	}
	if req.DailyReviewTarget != nil {
		if *req.DailyReviewTarget < 1 || *req.DailyReviewTarget > 100 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Daily review target must be between 1 and 100"})
		}
		updates["daily_review_target"] = *req.DailyReviewTarget
	}
	if req.CurrentJLPTLevel != nil {
		if *req.CurrentJLPTLevel < 1 || *req.CurrentJLPTLevel > 5 {
			return c.Status(400).JSON(fiber.Map{"error": "JLPT level must be between 1 and 5"})
		}
		updates["current_jlpt_level"] = *req.CurrentJLPTLevel
	}
	if req.JLPTLevelAssessedAt != nil {
		updates["jlpt_level_assessed_at"] = *req.JLPTLevelAssessedAt
	}
	if req.JLPTLevelAssessmentMethod != nil {
		updates["jlpt_level_assessment_method"] = *req.JLPTLevelAssessmentMethod
	}

	var settings models.UserSettings
	if err := h.loadSettings(userID, &settings); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get user settings"})
	}
	if len(updates) > 0 {
		result := h.DB.Model(&settings).Where("user_id = ?", userID).Updates(updates)
		if result.Error != nil || result.RowsAffected != 1 {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update user settings"})
		}
		if err := h.DB.Where("user_id = ?", userID).First(&settings).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to reload user settings"})
		}
	}
	return c.JSON(settings)
}

func (h *UserHandler) SetFavoriteGroup(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var req struct {
		GroupID *int64 `json:"group_id"`
	}

	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if req.GroupID != nil {
			// Lock the group before updating the user, in the same order as deletion.
			var group models.Group
			err := tx.Clauses(clause.Locking{Strength: "KEY SHARE"}).First(&group, *req.GroupID).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fiber.NewError(404, "Group not found")
			}
			if err != nil {
				return err
			}
			if group.UserID != nil && *group.UserID != userID {
				return fiber.NewError(403, "Not authorized to set this group as favorite")
			}
		}

		return tx.Model(&models.User{}).Where("id = ?", userID).Update("favorite_group_id", req.GroupID).Error
	})
	if err != nil {
		var requestError *fiber.Error
		if errors.As(err, &requestError) {
			return c.Status(requestError.Code).JSON(fiber.Map{"error": requestError.Message})
		}
		return c.Status(500).JSON(fiber.Map{"error": "Failed to update favorite group"})
	}

	return c.JSON(fiber.Map{"success": true})
}
