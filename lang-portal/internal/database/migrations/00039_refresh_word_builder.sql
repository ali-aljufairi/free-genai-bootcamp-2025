-- +goose Up
REFRESH MATERIALIZED VIEW CONCURRENTLY kanji_adjacency_map;

-- +goose Down
SELECT 1;
