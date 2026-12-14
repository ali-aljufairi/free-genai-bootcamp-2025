package flashcard

import (
	"database/sql"
	"strings"
	"testing"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestPostgresReviewQueries(t *testing.T) {
	db, err := gorm.Open(postgres.New(postgres.Config{Conn: &sql.DB{}}), &gorm.Config{
		DryRun: true, DisableAutomaticPing: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := NewFlashcardHandler(db)
	cfg := &FlashcardConfig{
		FlashcardType: FlashcardTypeWord, ContentSource: ContentSourceSRS, CardCount: 5,
		WordOptions: &WordPracticeOptions{ShowKana: true, AskForPartOfSpeech: true},
	}
	picks, err := h.candidateQuery(42, cfg)
	if err != nil {
		t.Fatal(err)
	}
	stmt := picks.Find(&[]flashcardCandidate{}).Statement
	query := db.Dialector.Explain(stmt.SQL.String(), stmt.Vars...)
	limit := strings.Index(query, "LIMIT")
	for _, condition := range []string{"p.user_id = 42", "p.item_type = 'word'", "p.next_due <= CURRENT_TIMESTAMP", "ORDER BY p.next_due, p.item_id"} {
		if index := strings.Index(query, condition); index < 0 || index >= limit {
			t.Fatalf("missing %s before limit: %s", condition, query)
		}
	}

	var locked string
	err = db.Callback().Query().After("gorm:query").Register("capture_session", func(tx *gorm.DB) {
		locked = tx.Dialector.Explain(tx.Statement.SQL.String(), tx.Statement.Vars...)
	})
	if err != nil {
		t.Fatal(err)
	}
	_, _, _ = getFlashcardSession(db, 123, 42)
	for _, condition := range []string{"user_id = 42", "id = 123", "notes -> 'flashcard_config'", "FOR UPDATE"} {
		if !strings.Contains(locked, condition) {
			t.Fatalf("missing %s in session query: %s", condition, locked)
		}
	}
}
