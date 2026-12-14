-- +goose Up
-- Quiz scores formerly used the display position as item_id. Preserve those
-- ambiguous rows. Use the actual child row IDs in separate namespaces going
-- forward so a grammar question never marks a grammar point as learned.
ALTER TYPE review_item_enum ADD VALUE IF NOT EXISTS 'grammar_question';
ALTER TYPE review_item_enum ADD VALUE IF NOT EXISTS 'reading_question';

-- +goose Down
-- Removing a PostgreSQL enum value requires rebuilding dependent columns and
-- risks deleting learner progress. Older services can ignore the new values.
SELECT 1;
