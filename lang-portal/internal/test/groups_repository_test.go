package test

import (
	"testing"

	"lang-portal/internal/repositories"
	"lang-portal/internal/testdb"
)

func TestGroupsStore_GetOrCreate_Idempotent(t *testing.T) {
	db := testdb.Open(t, `CREATE TEMP TABLE groups (
		id BIGSERIAL PRIMARY KEY, user_id BIGINT, name TEXT NOT NULL,
		description TEXT, created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE UNIQUE INDEX idx_groups_user_name ON groups (user_id, name) WHERE user_id IS NOT NULL;
    CREATE UNIQUE INDEX idx_groups_name_system ON groups (name) WHERE user_id IS NULL;
    INSERT INTO groups(name) VALUES ('Favorites');
    `)
	const testUserID int64 = 1
	const groupName = "Favorites"

	store := repositories.NewGroupsStore(db)

	desc := "Your favorite vocabulary items"

	g1, err := store.GetOrCreate(groupName, &desc, testUserID)
	if err != nil {
		t.Fatalf("GetOrCreate (first) returned error: %v", err)
	}
	if g1 == nil {
		t.Fatal("GetOrCreate (first) returned nil group")
	}

	g2, err := store.GetOrCreate(groupName, &desc, testUserID)
	if err != nil {
		t.Fatalf("GetOrCreate (second) returned error: %v", err)
	}
	if g2 == nil {
		t.Fatal("GetOrCreate (second) returned nil group")
	}

	if g1.ID != g2.ID {
		t.Fatalf("expected same group ID on subsequent GetOrCreate calls, got %d and %d", g1.ID, g2.ID)
	}

	if g1.UserID == nil || *g1.UserID != testUserID || g1.CreatedAt.IsZero() {
		t.Fatalf("created group missing owner or creation date: %+v", g1)
	}
	other, err := store.GetOrCreate(groupName, nil, 2)
	if err != nil || other.ID == g1.ID || other.UserID == nil || *other.UserID != 2 {
		t.Fatalf("another learner's group must be separate: %+v, %v", other, err)
	}
	changed := "Study tonight"
	updated, err := store.GetOrCreate(groupName, &changed, testUserID)
	if err != nil || updated.ID != g1.ID || updated.Description == nil || *updated.Description != changed {
		t.Fatalf("description update failed: %+v, %v", updated, err)
	}
	kept, err := store.GetOrCreate(groupName, nil, testUserID)
	if err != nil || kept.Description == nil || *kept.Description != changed {
		t.Fatalf("unspecified description was overwritten: %+v, %v", kept, err)
	}
	var count int64
	if err := db.Table("groups").Where("description IS NULL").Count(&count).Error; err != nil || count != 2 {
		t.Fatalf("system and other learner groups changed: %d, %v", count, err)
	}
	if err := db.Exec("SELECT setval('pg_temp.groups_id_seq', 1, false)").Error; err != nil {
		t.Fatal(err)
	}
	if result, err := store.GetOrCreate("Another group", nil, testUserID); err == nil || result != nil {
		t.Fatalf("unexpected recovery from primary key conflict: %+v, %v", result, err)
	}
	var sequence int64
	if err := db.Raw("SELECT last_value FROM pg_temp.groups_id_seq").Scan(&sequence).Error; err != nil || sequence != 1 {
		t.Fatalf("group creation must not reset a database sequence: %d, %v", sequence, err)
	}
}
