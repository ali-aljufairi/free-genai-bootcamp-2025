// Package furigana annotates Japanese study text locally. No text is retained
// or passed to a language model or external dictionary.
package furigana

import (
	"context"
	"errors"
	"strings"
	"sync"
	"unicode"
	"unicode/utf8"

	"github.com/gofiber/fiber/v2"
	"github.com/ikawaha/kagome-dict/ipa"
	"github.com/ikawaha/kagome/v2/tokenizer"
	"github.com/lib/pq"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var analyzer = sync.OnceValues(func() (*tokenizer.Tokenizer, error) {
	return tokenizer.New(ipa.Dict(), tokenizer.OmitBosEos())
})

// WarmUp loads the embedded dictionary before the API starts accepting requests.
func WarmUp() error {
	_, err := analyzer()
	return err
}

// Span is one kanji reading annotation returned with opt-in page data. Start
// and End count Unicode code points, matching Array.from in the client.
type Span struct {
	Start int    `json:"start"`
	End   int    `json:"end"`
	Kana  string `json:"kana"`
	Level int    `json:"level"`
	lemma string
}

var ErrInvalidInput = errors.New("furigana input exceeds limits")

// AnnotateLines shares the analyzer and one batched dictionary lookup used by
// the standalone endpoint. It never logs the supplied learner text.
func AnnotateLines(db *gorm.DB, ctx context.Context, input []string) ([][]Span, error) {
	if len(input) == 0 {
		return [][]Span{}, nil
	}
	if len(input) > 40 {
		return nil, ErrInvalidInput
	}
	total := 0
	for _, line := range input {
		total += utf8.RuneCountInString(line)
		if total > 8000 || strings.IndexByte(line, 0) >= 0 {
			return nil, ErrInvalidInput
		}
	}
	t, err := analyzer()
	if err != nil {
		return nil, err
	}
	lines := make([][]Span, len(input))
	terms := map[string]int{}
	var unique []string
	for i, line := range input {
		lines[i] = annotate(t, line)
		for _, s := range lines[i] {
			if _, ok := terms[s.lemma]; !ok {
				unique = append(unique, s.lemma)
				terms[s.lemma] = 0
			}
		}
	}
	if len(unique) == 0 {
		return lines, nil
	}
	if db == nil {
		return nil, errors.New("furigana lookup unavailable")
	}
	var levels []struct {
		Kanji string
		Level int
	}
	// The learner's words must not appear in a slow-query or error log.
	err = db.WithContext(ctx).Session(&gorm.Session{Logger: logger.Discard}).Raw(
		"SELECT kanji, MAX(jlpt) AS level FROM words WHERE kanji=ANY(?::text[]) AND jlpt BETWEEN 1 AND 5 GROUP BY kanji", pq.Array(unique)).Scan(&levels).Error
	if err != nil {
		return nil, err
	}
	for _, w := range levels {
		terms[w.Kanji] = w.Level
	}
	for _, line := range lines {
		for i := range line {
			line[i].Level = terms[line[i].lemma]
		}
	}
	return lines, nil
}

func hiragana(r rune) rune {
	if 'ァ' <= r && r <= 'ヶ' {
		return r - ('ァ' - 'ぁ')
	}
	return r
}

func kanji(r rune) bool { return unicode.Is(unicode.Han, r) || r == '々' }

// Keep kana around a kanji stem on the baseline, including inflected endings.
func annotate(t *tokenizer.Tokenizer, text string) []Span {
	out := []Span{}
	if !strings.ContainsFunc(text, kanji) {
		return out
	}
	for _, word := range t.Tokenize(text) {
		if !strings.ContainsFunc(word.Surface, kanji) {
			continue
		}
		kana, ok := word.Reading()
		if !ok || kana == "*" || kana == "" {
			continue
		}
		reading := []rune(strings.Map(hiragana, kana))
		surface := []rune(word.Surface)
		start, end := word.Start, word.End
		for len(surface) > 0 && len(reading) > 0 && !kanji(surface[0]) && hiragana(surface[0]) == reading[0] {
			start++
			surface = surface[1:]
			reading = reading[1:]
		}
		for len(surface) > 0 && len(reading) > 0 && !kanji(surface[len(surface)-1]) && hiragana(surface[len(surface)-1]) == reading[len(reading)-1] {
			end--
			surface = surface[:len(surface)-1]
			reading = reading[:len(reading)-1]
		}
		if start >= end || len(reading) == 0 {
			continue
		}
		lemma, ok := word.BaseForm()
		if !ok || lemma == "*" {
			lemma = word.Surface
		}
		out = append(out, Span{Start: start, End: end, Kana: string(reading), lemma: lemma})
	}
	return out
}

func Handler(db *gorm.DB) fiber.Handler {
	return func(c *fiber.Ctx) error {
		c.Set(fiber.HeaderCacheControl, "private, no-store")
		if id, _ := c.Locals("user_id").(int64); id <= 0 {
			return c.SendStatus(401)
		}
		var input struct {
			Lines []string `json:"lines"`
		}
		if len(c.Body()) > 64<<10 || c.BodyParser(&input) != nil || len(input.Lines) == 0 || len(input.Lines) > 40 {
			return c.SendStatus(400)
		}
		lines, err := AnnotateLines(db, c.UserContext(), input.Lines)
		if errors.Is(err, ErrInvalidInput) {
			return c.SendStatus(400)
		}
		if err != nil {
			return c.SendStatus(503)
		}
		return c.JSON(fiber.Map{"lines": lines})
	}
}
