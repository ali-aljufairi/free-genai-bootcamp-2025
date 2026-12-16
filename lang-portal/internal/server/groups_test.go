package server

import (
	"testing"

	"lang-portal/internal/testdb"
)

func TestDeletePersonalGroup(t *testing.T) {
	// Simulated Clerk users with the group FK actions from migrations 00004, 00021 and 00038.
	db := testdb.Open(t, `
		CREATE TEMP TABLE users(id BIGINT PRIMARY KEY, clerk_id TEXT UNIQUE, updated_at TIMESTAMPTZ);
		INSERT INTO users(id, clerk_id) VALUES (11,'user_one'),(22,'user_two');
		CREATE TEMP TABLE groups(id INT PRIMARY KEY, user_id BIGINT REFERENCES users(id));
		INSERT INTO groups VALUES (1,11),(2,11),(3,22),(4,NULL);
		ALTER TABLE users ADD COLUMN favorite_group_id INT REFERENCES groups(id);
		UPDATE users SET favorite_group_id = 3 WHERE id = 22;
		CREATE TEMP TABLE words(id INT PRIMARY KEY);
		CREATE TEMP TABLE kanji(id INT PRIMARY KEY);
		INSERT INTO words VALUES (6);
		INSERT INTO kanji VALUES (7);
		CREATE TEMP TABLE word_groups(
			word_id INT REFERENCES words(id) ON DELETE CASCADE,
			group_id INT REFERENCES groups(id) ON DELETE CASCADE,
			PRIMARY KEY(word_id, group_id));
		CREATE TEMP TABLE kanji_groups(
			kanji_id INT REFERENCES kanji(id) ON DELETE CASCADE,
			group_id INT REFERENCES groups(id) ON DELETE CASCADE,
			PRIMARY KEY(kanji_id, group_id));
		INSERT INTO word_groups VALUES (6,1),(6,3);
		INSERT INTO kanji_groups VALUES (7,1),(7,3);
		CREATE TEMP TABLE study_sessions(
			id BIGINT PRIMARY KEY, user_id BIGINT REFERENCES users(id), unit_id INT,
			group_id INT REFERENCES groups(id) ON DELETE SET NULL);
		CREATE TEMP TABLE review_items(
			session_id BIGINT REFERENCES study_sessions(id) ON DELETE CASCADE, item_id INT, correct BOOLEAN);
		CREATE TEMP TABLE progress(user_id BIGINT REFERENCES users(id), item_id INT, correct_cnt INT);
		INSERT INTO study_sessions VALUES (101,11,9,1);
		INSERT INTO review_items VALUES (101,6,true);
		INSERT INTO progress VALUES (11,6,2);
		-- An FK forces the final delete to fail after the favorite was cleared.
		CREATE TEMP TABLE delete_blocker(group_id INT REFERENCES groups(id));
		INSERT INTO delete_blocker VALUES (1);
	`)
	f := signedAccessFixture(t, db)
	first := f.bearer(t, "user_one", nil)
	second := f.bearer(t, "user_two", nil)
	expectCount := func(query string, want int) {
		t.Helper()
		var count int
		if err := db.Raw(query).Scan(&count).Error; err != nil {
			t.Fatal(err)
		}
		if count != want {
			t.Fatalf("%s = %d, want %d", query, count, want)
		}
	}

	f.request(t, "", "DELETE", "/groups/1", "", 401)
	f.request(t, first, "DELETE", "/groups/0", "", 400)
	f.request(t, second, "DELETE", "/groups/1", "", 403)
	f.request(t, first, "DELETE", "/groups/3", "", 403)
	f.request(t, first, "DELETE", "/groups/4", "", 403)
	expectCount("SELECT count(*) FROM groups", 4)
	f.request(t, first, "DELETE", "/groups/2", "", 204)

	f.request(t, first, "PUT", "/users/me/favorite_group", `{"group_id":1}`, 200)
	f.request(t, first, "DELETE", "/groups/1", "", 500)
	expectCount("SELECT count(*) FROM users WHERE id = 11 AND favorite_group_id = 1", 1)
	expectCount("SELECT count(*) FROM word_groups WHERE group_id = 1", 1)
	expectCount("SELECT count(*) FROM kanji_groups WHERE group_id = 1", 1)
	expectCount("SELECT count(*) FROM study_sessions WHERE id = 101 AND group_id = 1", 1)
	if err := db.Exec("DROP TABLE delete_blocker").Error; err != nil {
		t.Fatal(err)
	}

	f.request(t, first, "DELETE", "/groups/1", "", 204)
	f.request(t, first, "DELETE", "/groups/1", "", 404)
	f.request(t, first, "PUT", "/users/me/favorite_group", `{"group_id":1}`, 404)
	expectCount("SELECT count(*) FROM groups WHERE id IN (1,2)", 0)
	expectCount("SELECT count(*) FROM groups WHERE id IN (3,4)", 2)
	expectCount("SELECT count(*) FROM users WHERE id = 11 AND favorite_group_id IS NULL", 1)
	expectCount("SELECT count(*) FROM users WHERE id = 22 AND favorite_group_id = 3", 1)
	expectCount("SELECT count(*) FROM word_groups WHERE group_id = 1", 0)
	expectCount("SELECT count(*) FROM kanji_groups WHERE group_id = 1", 0)
	expectCount("SELECT count(*) FROM word_groups WHERE group_id = 3 AND word_id = 6", 1)
	expectCount("SELECT count(*) FROM kanji_groups WHERE group_id = 3 AND kanji_id = 7", 1)
	expectCount("SELECT count(*) FROM words WHERE id = 6", 1)
	expectCount("SELECT count(*) FROM kanji WHERE id = 7", 1)
	expectCount("SELECT count(*) FROM study_sessions WHERE id = 101 AND user_id = 11 AND unit_id = 9 AND group_id IS NULL", 1)
	expectCount("SELECT count(*) FROM review_items WHERE session_id = 101 AND item_id = 6 AND correct", 1)
	expectCount("SELECT count(*) FROM progress WHERE user_id = 11 AND item_id = 6 AND correct_cnt = 2", 1)
}
