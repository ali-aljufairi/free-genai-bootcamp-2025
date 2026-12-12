-- +goose Up
CREATE TABLE IF NOT EXISTS trial_codes (
    code_hash BYTEA PRIMARY KEY CHECK (octet_length(code_hash) = 32),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    redeem_by TIMESTAMPTZ,
    user_id BIGINT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    redeemed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ GENERATED ALWAYS AS (
        ((redeemed_at AT TIME ZONE 'UTC') + INTERVAL '2 months') AT TIME ZONE 'UTC'
    ) STORED,
    CHECK ((user_id IS NULL) = (redeemed_at IS NULL)),
    CHECK (redeemed_at < redeem_by)
);

-- +goose Down
SELECT 1;
