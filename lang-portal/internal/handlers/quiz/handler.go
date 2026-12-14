package quiz

import (
	"errors"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type Handler struct {
	db   *gorm.DB
	kind Kind
}

func New(db *gorm.DB, kind Kind) *Handler {
	return &Handler{db: db, kind: kind}
}

func fail(c *fiber.Ctx, status int, msg string) error {
	return c.Status(status).JSON(fiber.Map{"error": msg})
}

func (h *Handler) Start(c *fiber.Ctx) error {
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	var config Config
	if err := c.BodyParser(&config); err != nil {
		return fail(c, fiber.StatusBadRequest, "Invalid quiz configuration")
	}
	if err := config.validate(h.kind); err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	session, err := start(h.db.WithContext(c.UserContext()), h.kind, userID, config)
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to start quiz")
	}
	return c.Status(fiber.StatusCreated).JSON(session)
}

func (h *Handler) Submit(c *fiber.Ctx) error {
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	var input Submission
	if err := c.BodyParser(&input); err != nil || input.SessionID <= 0 || len(input.Answers) > 100 {
		return fail(c, fiber.StatusBadRequest, "Invalid quiz submission")
	}
	result, err := submit(h.db.WithContext(c.UserContext()), h.kind, userID, input)
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		return fail(c, fiber.StatusNotFound, "Quiz session not found")
	case errors.Is(err, errAnswers):
		return fail(c, fiber.StatusBadRequest, err.Error())
	case errors.Is(err, errConflict), errors.Is(err, errLegacy):
		return fail(c, fiber.StatusConflict, err.Error())
	case err != nil:
		return fail(c, fiber.StatusInternalServerError, "Could not save this quiz. Retry the same answers.")
	}
	return c.JSON(result)
}

func (h *Handler) History(c *fiber.Ctx) error {
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	page := max(c.QueryInt("page", 1), 1)
	size := c.QueryInt("pageSize", 10)
	if size < 1 || size > 50 {
		size = 10
	}
	sessions, total, err := history(h.db.WithContext(c.UserContext()), h.kind, userID, size, (page-1)*size)
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to get quiz history")
	}
	return c.JSON(fiber.Map{"sessions": sessions, "total": total, "page": page, "pageSize": size, "totalPages": (total + int64(size) - 1) / int64(size)})
}
