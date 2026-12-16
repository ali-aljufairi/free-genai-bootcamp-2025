package word_builder

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"lang-portal/internal/config"
	"lang-portal/internal/curriculum"
	"log"
	"sort"
	"time"

	pq "github.com/lib/pq"
	"github.com/redis/go-redis/v9"
)

func wordCacheKey(ids []int64, level int) string {
	sorted := append([]int64(nil), ids...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i] < sorted[j] })
	return fmt.Sprintf("word_builder:compounds:v2:n%d:%v", level, sorted)
}

func computeValidWords(ctx context.Context, kanji []KanjiData, sqlDB *sql.DB, jlptLevel int) ([]ValidWord, error) {
	if len(kanji) == 0 {
		return []ValidWord{}, nil
	}

	cacheClient := config.GetCacheClient()

	kanjiIDs := make([]int64, len(kanji))
	for i, k := range kanji {
		kanjiIDs[i] = k.ID
	}

	var cacheKey string
	if cacheClient != nil {
		cacheKey = wordCacheKey(kanjiIDs, jlptLevel)
		cachedData, err := cacheClient.Get(ctx, cacheKey).Result()
		if err == nil {
			var cachedWords []ValidWord
			if err := json.Unmarshal([]byte(cachedData), &cachedWords); err == nil {
				log.Printf("[ComputeValidWords] Cache HIT: %d words", len(cachedWords))
				return cachedWords, nil
			}
			log.Printf("[ComputeValidWords] Cache deserialization error: %v, fetching fresh data", err)
		} else if err != redis.Nil {
			log.Printf("[ComputeValidWords] Cache GET error: %v, fetching fresh data", err)
		}
	}

	validWords, err := queryValidWords(ctx, sqlDB, kanjiIDs, jlptLevel)
	if err != nil {
		return nil, err
	}

	if cacheClient != nil && len(validWords) > 0 {
		dataJSON, err := json.Marshal(validWords)
		if err == nil {
			ttl := 1 * time.Hour
			if setErr := cacheClient.Set(ctx, cacheKey, dataJSON, ttl).Err(); setErr != nil {
				log.Printf("[ComputeValidWords] Failed to cache words: %v", setErr)
			} else {
				log.Printf("[ComputeValidWords] Cached %d words (TTL=%v)", len(validWords), ttl)
			}
		}
	}

	return validWords, nil
}

func queryValidWords(ctx context.Context, db *sql.DB, ids []int64, level int) ([]ValidWord, error) {
	low, high := levelRange(level)
	rows, err := db.QueryContext(ctx, `
        WITH candidates AS (
            SELECT DISTINCT from_id
            FROM item_relations
            WHERE from_type='word' AND rel_type='USES_KANJI' AND to_type='kanji'
              AND to_id::BIGINT = ANY($1::BIGINT[])
        ), components AS (
            SELECT ir.from_id, array_agg(DISTINCT ir.to_id::BIGINT ORDER BY ir.to_id::BIGINT) AS ids
            FROM item_relations ir
            JOIN candidates c ON c.from_id=ir.from_id
            WHERE ir.from_type='word' AND ir.rel_type='USES_KANJI' AND ir.to_type='kanji'
            GROUP BY ir.from_id
        )
        SELECT item.id, item.kanji, `+curriculum.Kana+`, `+curriculum.English+`, c.ids
        FROM components c JOIN words item ON item.id=c.from_id
        WHERE c.ids <@ $1::BIGINT[]
          AND item.kanji ~ '^[\u4E00-\u9FFF]+$'
          AND LENGTH(item.kanji) BETWEEN 2 AND 4
          AND (item.jlpt IS NULL OR item.jlpt BETWEEN $2 AND $3)
        ORDER BY cardinality(c.ids) DESC, item.kanji`, pq.Array(ids), low, high)
	if err != nil {
		return nil, fmt.Errorf("failed to query valid words: %w", err)
	}
	defer rows.Close()
	words := []ValidWord{}
	for rows.Next() {
		var word ValidWord
		if err := rows.Scan(&word.WordID, &word.Kanji, &word.Kana, &word.English, pq.Array(&word.KanjiIDs)); err != nil {
			return nil, fmt.Errorf("failed to scan word: %w", err)
		}
		words = append(words, word)
	}
	return words, rows.Err()
}
