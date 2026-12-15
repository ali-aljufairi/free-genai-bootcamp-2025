package quiz

import (
	"bufio"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// Run with SORAMI_QUIZ_SEED_DIR pointing to the curriculum NDJSON bundle:
// go test ./internal/handlers/quiz -run '^TestAuditQuizFeedback$' -v
func TestAuditQuizFeedback(t *testing.T) {
	dir := os.Getenv("SORAMI_QUIZ_SEED_DIR")
	if dir == "" {
		t.Skip("set SORAMI_QUIZ_SEED_DIR to audit the local seed")
	}
	levels := make(map[int64]int)
	readAuditRows(t, filepath.Join(dir, "jlpt_questions.ndjson"), func(row struct {
		ID    int64 `json:"id"`
		Level int   `json:"level"`
	}) {
		levels[row.ID] = row.Level
	})
	type count struct {
		total, missing int
	}
	for _, kind := range []Kind{Grammar, Reading} {
		t.Logf("%s: level | type | missing | total", kind)
		var byLevel [6]map[string]count
		readAuditRows(t, filepath.Join(dir, "jlpt_"+string(kind)+"_questions.ndjson"), func(row struct {
			QuestionID   int64             `json:"question_id"`
			QuestionType string            `json:"question_type"`
			Answers      []string          `json:"answers"`
			Explanation  string            `json:"explanation"`
			Explanations map[string]string `json:"explanations"`
		}) {
			level := levels[row.QuestionID]
			if level < 1 || level > 5 {
				t.Fatalf("invalid level %d for question %d", level, row.QuestionID)
			}
			if byLevel[level] == nil {
				byLevel[level] = make(map[string]count)
			}
			content := row.Explanations["en"]
			if strings.TrimSpace(content) == "" {
				content = row.Explanation
			}
			f := parseFeedback(&content, len(row.Answers))
			c := byLevel[level][row.QuestionType]
			c.total++
			if f.Explanation == "" && f.Structure == "" {
				c.missing++
			}
			byLevel[level][row.QuestionType] = c
		})
		for level, counts := range byLevel {
			types := make([]string, 0, len(counts))
			for kind := range counts {
				types = append(types, kind)
			}
			slices.Sort(types)
			for _, kind := range types {
				c := counts[kind]
				t.Logf("N%d | %s | %d | %d", level, kind, c.missing, c.total)
			}
		}
	}
}

func readAuditRows[T any](t *testing.T, path string, visit func(T)) {
	t.Helper()
	file, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	scanner := bufio.NewScanner(file)
	scanner.Buffer(make([]byte, 64*1024), 8*1024*1024)
	for scanner.Scan() {
		var row T
		if err := json.Unmarshal(scanner.Bytes(), &row); err != nil {
			t.Fatalf("decode %s: %v", filepath.Base(path), err)
		}
		visit(row)
	}
	if err := scanner.Err(); err != nil {
		t.Fatal(err)
	}
}
