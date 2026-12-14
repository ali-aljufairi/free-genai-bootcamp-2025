package group

import (
	"errors"
	"lang-portal/internal/database/models"
)

func (req *GroupRequest) validate() error {
	if req.Name == "" {
		return errors.New("name is required")
	}

	if len(req.Name) > 100 {
		return errors.New("name cannot exceed 100 characters")
	}

	if req.Description != nil && len(*req.Description) > 500 {
		return errors.New("description cannot exceed 500 characters")
	}

	return nil
}

func (h *GroupHandler) validateGroupOwnership(group *models.Group, userID int64) error {
	if group.UserID == nil || *group.UserID != userID {
		return errors.New("not authorized to modify this group")
	}

	return nil
}

func (h *GroupHandler) validateAddWordRequest(req *AddWordRequest) error {
	if req.WordID <= 0 {
		return errors.New("word_id must be positive")
	}
	return nil
}

func (h *GroupHandler) validateAddKanjiRequest(req *AddKanjiRequest) error {
	if req.KanjiID <= 0 {
		return errors.New("kanji_id must be positive")
	}
	return nil
}
