package quiz

import (
	"fmt"
	"math/rand/v2"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/lib/pq"
	"gorm.io/gorm"
)

const (
	ClipFamiliar    = "familiar"
	ClipWordMeaning = "word_meaning"
	ClipReading     = "word_reading"
)

func wordMode(kind string) bool {
	return kind == ClipFamiliar || kind == ClipWordMeaning || kind == ClipReading
}

type clipWord struct {
	ID       int64
	Term     string
	Kana     string
	English  string
	Familiar bool
}

type clipVocabulary struct {
	terms   map[string]clipWord
	choices []clipWord
}

// The dictionary can contain several rows for the same spelling. Keep one
// unambiguous entry, preserving progress on any identical duplicate.
func dictionary(rows []clipWord) map[string]clipWord {
	out := map[string]clipWord{}
	ambiguous := map[string]bool{}
	for _, w := range rows {
		w.Term, w.Kana, w.English = strings.TrimSpace(w.Term), strings.TrimSpace(w.Kana), strings.TrimSpace(w.English)
		if w.Term == "" || w.English == "" || w.Kana == "" || ambiguous[w.Term] {
			continue
		}
		if old, ok := out[w.Term]; ok {
			if old.Kana != w.Kana || normalize(old.English) != normalize(w.English) {
				delete(out, w.Term)
				ambiguous[w.Term] = true
				continue
			}
			if old.Familiar && !w.Familiar || old.Familiar == w.Familiar && old.ID < w.ID {
				w = old
			}
		}
		out[w.Term] = w
	}
	return out
}

// Match whole kanji and katakana runs, never a fragment of a longer compound.
func clipTerms(line string) []string {
	var terms []string
	for _, token := range runs(line) {
		terms = append(terms, token.text)
	}
	return terms
}

func loadClipWords(db *gorm.DB, userID int64, picks []clipRow) (clipVocabulary, error) {
	var vocab clipVocabulary
	unique := map[string]bool{}
	var terms []string
	for _, c := range picks {
		for _, term := range clipTerms(c.Japanese) {
			if !unique[term] {
				terms = append(terms, term)
				unique[term] = true
			}
		}
	}
	if len(terms) == 0 {
		return vocab, nil
	}
	var rows []clipWord
	err := db.Table("words AS w").Select(`w.id, w.kanji AS term, w.kana, w.english, COALESCE(p.correct_cnt,0)>0 AS familiar`).
		Joins("LEFT JOIN progress AS p ON p.item_id=w.id AND p.item_type='word' AND p.user_id=?", userID).
		Where("w.kanji = ANY(?::text[])", pq.Array(terms)).Find(&rows).Error
	if err != nil {
		return vocab, err
	}
	vocab.terms = dictionary(rows)
	if len(vocab.terms) == 0 {
		return vocab, nil
	}
	// Include public alternatives so a single clip can still be practiced.
	err = db.Table("words").Select("kanji AS term, kana, english").
		Where("length(kanji) BETWEEN 2 AND 8 AND kana <> kanji AND length(english) > 0").
		Order("RANDOM()").Limit(64).Find(&vocab.choices).Error
	return vocab, err
}

func (w clipWord) gloss() string {
	first, _, _ := strings.Cut(w.English, ",")
	first, _, _ = strings.Cut(first, ";")
	return strings.TrimSpace(first)
}

func (w clipWord) answer(kind string) string {
	switch kind {
	case ClipReading:
		if !strings.ContainsFunc(w.Term, func(r rune) bool { return unicode.Is(unicode.Han, r) }) || w.Kana == w.Term {
			return ""
		}
		return w.Kana
	case ClipWordMeaning:
		return w.gloss()
	default:
		return w.Term
	}
}

func (v clipVocabulary) target(line, kind string) (clipWord, bool) {
	var best clipWord
	for _, term := range clipTerms(line) {
		w, ok := v.terms[term]
		if !ok || (kind == ClipFamiliar && !w.Familiar) || normalize(w.answer(kind)) == "" || utf8.RuneCountInString(w.gloss()) > 65 {
			continue
		}
		if best.Term == "" || (!best.Familiar && w.Familiar) {
			best = w
		}
	}
	return best, best.Term != ""
}

func (v clipVocabulary) question(c clipRow, kind string, rng *rand.Rand) (Question, bool) {
	word, ok := v.target(c.Japanese, kind)
	if !ok {
		return Question{}, false
	}
	answer := word.answer(kind)
	seen := map[string]bool{normalize(answer): true}
	var wrong []string
	for _, i := range rng.Perm(len(v.choices)) {
		other := v.choices[i]
		option := other.answer(kind)
		key := normalize(option)
		if key == "" || seen[key] || strings.TrimSpace(other.Kana) == "" || other.Kana == word.Kana ||
			strings.Contains(c.Japanese, other.Term) || strings.Contains(c.Japanese, other.Kana) ||
			utf8.RuneCountInString(option) > 65 {
			continue
		}
		if kind == ClipWordMeaning && (strings.Contains(normalize(word.English), key) || strings.Contains(normalize(other.English), normalize(answer))) {
			continue
		}
		seen[key] = true
		wrong = append(wrong, option)
		if len(wrong) == 3 {
			break
		}
	}
	if len(wrong) == 0 {
		return Question{}, false
	}
	detail := fmt.Sprintf("%s（%s） · %s", word.Term, word.Kana, word.gloss())
	if word.Term == word.Kana {
		detail = word.Term + " · " + word.gloss()
	}
	detail += "\n" + c.Japanese
	q := Question{ID: c.ID, WordID: word.ID, QuestionID: c.ID, QuestionType: kind, Clip: c.media(), Explanation: &detail}
	switch kind {
	case ClipFamiliar:
		q.QuestionText = "Which word from your vocabulary practice do you hear?"
	case ClipWordMeaning:
		q.QuestionText = fmt.Sprintf("What does 「%s」 mean in English?", word.Term)
	case ClipReading:
		q.QuestionText = fmt.Sprintf("How do you read 「%s」?", word.Term)
	}
	q.Answers, q.CorrectIndex = withAnswer(answer, wrong, rng)
	return q, true
}
