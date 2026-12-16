package group

import (
	"errors"
	"lang-portal/internal/repositories"
	"lang-portal/internal/services"
	"strconv"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type GroupHandler struct {
	Store   *repositories.GroupsStore
	Service *services.GroupsService
}

func NewGroupHandler(store *repositories.GroupsStore, service *services.GroupsService) *GroupHandler {
	return &GroupHandler{
		Store:   store,
		Service: service,
	}
}

func (h *GroupHandler) GetGroups(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groups, err := h.getGroupsFromStore(userID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to get groups"})
	}

	return c.JSON(groups)
}

func (h *GroupHandler) CreateGroup(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var req GroupRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if err := req.validate(); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}

	group, err := h.createGroupInStore(req.Name, req.Description, userID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to create group"})
	}

	return c.Status(201).JSON(group)
}

func (h *GroupHandler) UpdateGroup(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groupID, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid group ID"})
	}

	var req GroupRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if err := req.validate(); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}

	group, err := h.updateGroupInStore(groupID, req.Name, req.Description, userID)
	if err != nil {
		if err.Error() == "group not found" {
			return c.Status(404).JSON(fiber.Map{"error": err.Error()})
		}
		if err.Error() == "not authorized to modify this group" {
			return c.Status(403).JSON(fiber.Map{"error": err.Error()})
		}
		if err.Error() == "a group with this name already exists" {
			return c.Status(400).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(group)
}

func (h *GroupHandler) DeleteGroup(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groupID, err := strconv.ParseInt(c.Params("id"), 10, 32)
	if err != nil || groupID <= 0 {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid group ID"})
	}

	err = h.Service.DeleteGroup(groupID, userID)
	switch {
	case err == nil:
		return c.SendStatus(fiber.StatusNoContent)
	case errors.Is(err, gorm.ErrRecordNotFound):
		return c.Status(404).JSON(fiber.Map{"error": "Group not found"})
	case errors.Is(err, repositories.ErrGroupNotOwned):
		return c.Status(403).JSON(fiber.Map{"error": repositories.ErrGroupNotOwned.Error()})
	default:
		return c.Status(500).JSON(fiber.Map{"error": "Failed to delete group"})
	}
}

func (h *GroupHandler) AddWord(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groupID, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid group ID"})
	}

	if _, err := h.verifyGroupExistsAndOwnership(groupID, userID); err != nil {
		return c.Status(403).JSON(fiber.Map{"error": err.Error()})
	}

	var req AddWordRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if err := h.validateAddWordRequest(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}

	if err := h.Service.AddWord(groupID, req.WordID, userID); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{"success": true})
}

func (h *GroupHandler) RemoveWord(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groupID, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid group ID"})
	}

	wordID, err := strconv.ParseInt(c.Params("wordId"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid word ID"})
	}

	if _, err := h.verifyGroupExistsAndOwnership(groupID, userID); err != nil {
		return c.Status(403).JSON(fiber.Map{"error": err.Error()})
	}

	if err := h.Service.RemoveWord(groupID, wordID, userID); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{"success": true})
}

func (h *GroupHandler) AddKanji(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groupID, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid group ID"})
	}

	if _, err := h.verifyGroupExistsAndOwnership(groupID, userID); err != nil {
		return c.Status(403).JSON(fiber.Map{"error": err.Error()})
	}

	var req AddKanjiRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if err := h.validateAddKanjiRequest(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}

	if err := h.Service.AddKanji(groupID, req.KanjiID, userID); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{"success": true})
}

func (h *GroupHandler) RemoveKanji(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID == 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	groupID, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid group ID"})
	}

	kanjiID, err := strconv.ParseInt(c.Params("kanjiId"), 10, 64)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid kanji ID"})
	}

	if _, err := h.verifyGroupExistsAndOwnership(groupID, userID); err != nil {
		return c.Status(403).JSON(fiber.Map{"error": err.Error()})
	}

	if err := h.Service.RemoveKanji(groupID, kanjiID, userID); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{"success": true})
}
