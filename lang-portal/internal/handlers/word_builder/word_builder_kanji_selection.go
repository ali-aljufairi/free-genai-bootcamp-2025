package word_builder

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"lang-portal/internal/config"
	"log"
	"slices"
	"sort"
	"time"

	pq "github.com/lib/pq"
	"github.com/redis/go-redis/v9"
)

func (h *WordBuilderHandler) getKanjiDetails(kanjiIDs []int64) ([]KanjiData, error) {
	if len(kanjiIDs) == 0 {
		return []KanjiData{}, nil
	}

	ctx := context.Background()
	cacheClient := config.GetCacheClient()

	var cacheKey string
	if cacheClient != nil {
		sortedIDs := append([]int64(nil), kanjiIDs...)
		sort.Slice(sortedIDs, func(i, j int) bool { return sortedIDs[i] < sortedIDs[j] })
		cacheKey = fmt.Sprintf("word_builder:kanji_batch:%v", sortedIDs)

		cachedData, err := cacheClient.Get(ctx, cacheKey).Result()
		if err == nil {
			var cachedKanji []KanjiData
			if err := json.Unmarshal([]byte(cachedData), &cachedKanji); err == nil {
				log.Printf("[getKanjiDetails] Cache HIT for batch: %d kanji", len(cachedKanji))
				return cachedKanji, nil
			}
			log.Printf("[getKanjiDetails] Cache deserialization error: %v, fetching fresh data", err)
		} else if err != redis.Nil {
			log.Printf("[getKanjiDetails] Cache GET error: %v, fetching fresh data", err)
		}
	}

	sqlDB, err := h.DB.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get database connection: %w", err)
	}

	rows, err := sqlDB.QueryContext(ctx, `
        SELECT id, character, onyomi, kunyomi,
            COALESCE(meanings->>0, (string_to_array(detail, ','))[1], (string_to_array(heisig_en, ','))[1])
        FROM kanji
        WHERE id = ANY($1::BIGINT[])
        ORDER BY id`, pq.Array(kanjiIDs))
	if err != nil {
		return nil, fmt.Errorf("failed to query kanji details: %w", err)
	}
	defer rows.Close()

	result := make([]KanjiData, 0, len(kanjiIDs))
	for rows.Next() {
		var firstMeaning *string
		k := KanjiData{Meanings: []string{}}
		if err := rows.Scan(&k.ID, &k.Character, &k.Onyomi, &k.Kunyomi, &firstMeaning); err != nil {
			return nil, fmt.Errorf("failed to scan kanji: %w", err)
		}
		if firstMeaning != nil && *firstMeaning != "" {
			k.Meanings = append(k.Meanings, *firstMeaning)
		}
		result = append(result, k)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating rows: %w", err)
	}

	if cacheClient != nil && len(result) > 0 {

		dataJSON, err := json.Marshal(result)
		if err == nil {
			ttl := 1 * time.Hour
			if setErr := cacheClient.Set(ctx, cacheKey, dataJSON, ttl).Err(); setErr != nil {
				log.Printf("[getKanjiDetails] Failed to cache kanji batch: %v", setErr)
			} else {
				log.Printf("[getKanjiDetails] Cached kanji batch: %d kanji (TTL=%v)", len(result), ttl)
			}
		}
	}

	return result, nil
}

const boardSize = 6

var errNoBoard = errors.New("no playable Word Builder board available")

const pairQuery = `
	SELECT a.kanji_id, b.kanji_id
	FROM kanji_adjacency_map a
	JOIN kanji_adjacency_map b ON b.word_id = a.word_id AND b.kanji_id > a.kanji_id
	JOIN words w ON w.id = a.word_id
	WHERE length(w.kanji) = 2
	  AND (w.jlpt BETWEEN $3 AND $4 OR w.jlpt IS NULL)
	  AND a.kanji_jlpt BETWEEN $3 AND $4
	  AND b.kanji_jlpt BETWEEN $3 AND $4
	  AND a.kanji_id <> ALL($2::bigint[])
	  AND b.kanji_id <> ALL($2::bigint[])
	ORDER BY w.jlpt IS DISTINCT FROM $1, random()`

func levelRange(level int) (int, int) {
	return max(1, level-1), min(5, level+1)
}

func selectKanjiIDs(ctx context.Context, db *sql.DB, level int, excluded []int64) ([]int64, error) {
	if excluded == nil {
		excluded = []int64{}
	}
	low, high := levelRange(level)
	rows, err := db.QueryContext(ctx, pairQuery, level, pq.Array(excluded), low, high)
	if err != nil {
		return nil, fmt.Errorf("query playable compounds: %w", err)
	}
	defer rows.Close()

	neighbors := make(map[int64][]int64)
	var seeds []int64
	for rows.Next() {
		var a, b int64
		if err := rows.Scan(&a, &b); err != nil {
			return nil, err
		}
		seeds = append(seeds, a)
		neighbors[a] = append(neighbors[a], b)
		neighbors[b] = append(neighbors[b], a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return connectedBoard(seeds, neighbors)
}

func connectedBoard(seeds []int64, neighbors map[int64][]int64) ([]int64, error) {
	seen := make(map[int64]bool)
	var partial [boardSize + 1][]int64
	for _, seed := range seeds {
		if seen[seed] {
			continue
		}
		seen[seed] = true
		chain := []int64{seed}
		for i := 0; i < len(chain); i++ {
			for _, next := range neighbors[chain[i]] {
				if seen[next] {
					continue
				}
				seen[next] = true
				chain = append(chain, next)
				if len(chain) == boardSize {
					return chain, nil
				}
			}
		}
		for size := boardSize; size >= 2; size-- {
			if partial[size] != nil {
				continue
			}
			for take := min(size, len(chain)); take >= 2; take-- {
				if len(partial[size-take]) == size-take {
					partial[size] = slices.Concat(partial[size-take], chain[:take])
					break
				}
			}
		}
	}
	if partial[boardSize] == nil {
		return nil, errNoBoard
	}
	return partial[boardSize], nil
}

func (h *WordBuilderHandler) buildBoard(ctx context.Context, level int, excluded []int64) (RefreshResponse, error) {
	db, err := h.DB.DB()
	if err != nil {
		return RefreshResponse{}, err
	}
	ids, err := selectKanjiIDs(ctx, db, level, excluded)
	if err != nil {
		return RefreshResponse{}, err
	}
	kanji, err := h.getKanjiDetails(ids)
	if err != nil {
		return RefreshResponse{}, err
	}
	if len(kanji) != boardSize {
		return RefreshResponse{}, errNoBoard
	}
	words, err := computeValidWords(ctx, kanji, db, level)
	if err != nil {
		return RefreshResponse{}, err
	}
	if len(words) == 0 {
		return RefreshResponse{}, errNoBoard
	}
	return RefreshResponse{Kanji: kanji, ValidWords: words}, nil
}
