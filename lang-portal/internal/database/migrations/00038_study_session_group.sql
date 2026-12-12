-- +goose Up
-- A group-backed session and a curriculum unit are distinct. Old sessions
-- keep their existing unit and remain readable even if a group is deleted.
ALTER TABLE study_sessions
    ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL;

-- +goose Down
-- Earlier releases can ignore the nullable column. Retain existing history.
SELECT 1;
