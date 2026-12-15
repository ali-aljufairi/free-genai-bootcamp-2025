-- Run with psql against a migrated, disposable curriculum database.
BEGIN READ ONLY;

-- Dictionary reading alternatives with no curated mapping. Course source
-- segments are handled separately, and a candidate is not necessarily wrong.
SELECT id, jlpt, kanji, normalize_word_whitespace(raw_data ->> 'phonetic') AS readings,
       english, COUNT(*) OVER () AS total_candidates
FROM words
WHERE raw_data -> 'mean' <> 'null'::jsonb
  AND normalize_word_whitespace(raw_data ->> 'phonetic') LIKE '% %'
  AND NOT EXISTS (SELECT 1 FROM word_practice_senses WHERE headword = words.kanji)
ORDER BY jlpt, kanji, id;

WITH glosses AS (
    SELECT jlpt,
           NULLIF(TRIM(meanings ->> 0), '') AS old_key,
           NULLIF(TRIM(COALESCE(NULLIF(TRIM(heisig_en), ''),
                    NULLIF(TRIM(split_part(detail, ',', 1)), ''), meanings ->> 0)), '') AS new_key
    FROM kanji
)
SELECT jlpt, COUNT(*) AS entries,
       COUNT(*) FILTER (WHERE old_key IS DISTINCT FROM new_key) AS changed_keys
FROM glosses
GROUP BY ROLLUP (jlpt)
ORDER BY GROUPING(jlpt), jlpt;

COMMIT;
