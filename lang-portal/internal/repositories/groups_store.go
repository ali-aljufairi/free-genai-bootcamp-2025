package repositories

import (
	"errors"

	"lang-portal/internal/database/models"

	"gorm.io/gorm"
)

type GroupsStore struct {
	DB *gorm.DB
}

func NewGroupsStore(db *gorm.DB) *GroupsStore {
	return &GroupsStore{DB: db}
}

func (s *GroupsStore) ListByUser(userID int64) ([]models.Group, error) {
	var groups []models.Group
	err := s.DB.Where("user_id = ?", userID).Find(&groups).Error
	return groups, err
}

func groupIDsByItem(db *gorm.DB, userID int64, table, itemColumn string, itemIDs []int64) (map[int64][]int64, error) {
	if len(itemIDs) == 0 {
		return nil, nil
	}
	var memberships []struct {
		ItemID  int64
		GroupID int64
	}
	err := db.Table(table).Select(itemColumn+" AS item_id, group_id").
		Joins("JOIN groups AS g ON g.id = group_id").
		Where("g.user_id = ? AND "+itemColumn+" IN ?", userID, itemIDs).
		Order("group_id").Find(&memberships).Error
	if err != nil {
		return nil, err
	}
	groups := make(map[int64][]int64, len(itemIDs))
	for _, id := range itemIDs {
		groups[id] = []int64{}
	}
	for _, row := range memberships {
		groups[row.ItemID] = append(groups[row.ItemID], row.GroupID)
	}
	return groups, nil
}

func (s *GroupsStore) GetOrCreate(name string, description *string, userID int64) (*models.Group, error) {
	var group models.Group
	err := s.DB.Raw(`
        INSERT INTO groups (name, description, user_id)
        VALUES (?, ?, ?)
        ON CONFLICT (user_id, name) WHERE user_id IS NOT NULL
        DO UPDATE SET description = COALESCE(EXCLUDED.description, groups.description)
        RETURNING id, name, description, user_id, created_at
    `, name, description, userID).Scan(&group).Error
	if err != nil {
		return nil, err
	}
	return &group, nil
}

func (s *GroupsStore) GetByID(id int64) (*models.Group, error) {
	var group models.Group
	err := s.DB.First(&group, id).Error
	return &group, err
}

func (s *GroupsStore) Update(id int64, name string, description *string) (*models.Group, error) {
	var group models.Group
	if err := s.DB.First(&group, id).Error; err != nil {
		return nil, err
	}

	var existingGroup models.Group
	query := s.DB.Where("id != ? AND name = ?", id, name)

	if group.UserID == nil {
		query = query.Where("user_id IS NULL")
	} else {
		query = query.Where("user_id = ?", *group.UserID)
	}

	if err := query.First(&existingGroup).Error; err == nil {
		return nil, errors.New("a group with this name already exists")
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	group.Name = name
	group.Description = description
	if err := s.DB.Save(&group).Error; err != nil {
		return nil, err
	}

	return &group, nil
}

func (s *GroupsStore) RemoveWord(groupID, wordID int64) error {
	return s.DB.Table("word_groups").
		Where("group_id = ? AND word_id = ?", groupID, wordID).
		Delete(nil).Error
}

func (s *GroupsStore) RemoveKanji(groupID, kanjiID int64) error {
	return s.DB.Table("kanji_groups").
		Where("group_id = ? AND kanji_id = ?", groupID, kanjiID).
		Delete(nil).Error
}
