-- +goose Up
ALTER TABLE mochi_outfits
    ADD COLUMN scene TEXT NOT NULL DEFAULT 'none'
        CONSTRAINT mochi_outfits_scene_check CHECK (scene IN (
            'none', 'fuji', 'sakura_river', 'bamboo', 'lanterns', 'seaside', 'star_festival'
        ));

-- +goose Down
ALTER TABLE mochi_outfits DROP COLUMN scene;
