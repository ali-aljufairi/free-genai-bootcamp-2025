-- +goose Up
CREATE TABLE daily_review_adjustment (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    review_day DATE NOT NULL,
    zone TEXT NOT NULL,
    adjustment BIGINT NOT NULL
);

-- +goose Down
DROP TABLE daily_review_adjustment;
