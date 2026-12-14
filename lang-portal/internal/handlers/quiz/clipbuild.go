package quiz

import (
	"fmt"
	"math/rand/v2"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Clip question types.
const (
	ClipListening = "listening" // play the clip, choose the line you hear
	ClipCloze     = "cloze"     // the line with one word missing, choose the word
	ClipMeaning   = "meaning"   // the line in Japanese, choose the English meaning
)

const clipBlank = "＿＿＿"

// Clip player kinds.
const (
	ClipVideo   = "video"   // a clip file on the learner's own media server
	ClipYouTube = "youtube" // a saved moment, played in YouTube's embedded player
)

// ClipMedia is what the player needs. Files stay on the learner's server; a
// YouTube moment plays from the embed address between StartMS and EndMS.
type ClipMedia struct {
	Transcribed bool   `json:"transcribed,omitempty"`
	Kind        string `json:"kind"`
	ID          int64  `json:"clip_id,omitempty"`
	URL         string `json:"url,omitempty"`
	Series      string `json:"series"`
	Title       string `json:"title"`
	Episode     string `json:"episode,omitempty"`
	DurationMS  int    `json:"duration_ms"`
	StartMS     int    `json:"start_ms,omitempty"`
	EndMS       int    `json:"end_ms,omitempty"`
}

// clipRow is one stored clip.
type clipRow struct {
	Transcribed bool    `gorm:"column:transcribed"`
	ID          int64   `gorm:"column:id"`
	Source      string  `gorm:"column:source"`
	Series      string  `gorm:"column:series"`
	Title       string  `gorm:"column:title"`
	Season      *int    `gorm:"column:season"`
	Episode     *int    `gorm:"column:episode"`
	StartMS     int     `gorm:"column:start_ms"`
	EndMS       int     `gorm:"column:end_ms"`
	Japanese    string  `gorm:"column:japanese"`
	English     *string `gorm:"column:english"`
	MediaURL    string  `gorm:"column:media_url"`
}

func (c clipRow) media() *ClipMedia {
	m := &ClipMedia{Kind: ClipVideo, Transcribed: c.Transcribed, ID: c.ID, Series: c.Series, Title: c.Title, DurationMS: c.EndMS - c.StartMS}
	if c.Source == "youtube" {
		m.Kind, m.ID, m.URL, m.StartMS, m.EndMS = ClipYouTube, 0, c.MediaURL, c.StartMS, c.EndMS
	}
	switch {
	case c.Season != nil && c.Episode != nil:
		m.Episode = fmt.Sprintf("S%02dE%02d", *c.Season, *c.Episode)
	case c.Episode != nil:
		m.Episode = fmt.Sprintf("E%02d", *c.Episode)
	}
	return m
}

func (c clipRow) english() string {
	if c.English == nil {
		return ""
	}
	return strings.TrimSpace(*c.English)
}

// normalize compares lines without spacing or punctuation differences.
func normalize(s string) string {
	var b strings.Builder
	for _, r := range s {
		if unicode.IsSpace(r) || unicode.IsPunct(r) || unicode.IsSymbol(r) {
			continue
		}
		b.WriteRune(unicode.ToLower(r))
	}
	return b.String()
}

type script int

const (
	scriptOther script = iota
	scriptKanji
	scriptKatakana
)

func scriptOf(r rune) script {
	switch {
	case unicode.Is(unicode.Han, r) || r == '々':
		return scriptKanji
	case unicode.Is(unicode.Katakana, r) || r == 'ー':
		return scriptKatakana
	}
	return scriptOther
}

type run struct {
	text   string
	script script
}

// runs splits a line into kanji and katakana words of two or more characters.
// Without a tokenizer these runs are the clearest words to blank out.
func runs(line string) []run {
	var out []run
	var current []rune
	kind := scriptOther
	flush := func() {
		if kind != scriptOther && len(current) >= 2 {
			out = append(out, run{text: string(current), script: kind})
		}
		current = current[:0]
	}
	for _, r := range line {
		s := scriptOf(r)
		if s != kind {
			flush()
			kind = s
		}
		if s != scriptOther {
			current = append(current, r)
		}
	}
	flush()
	return out
}

// clozeTarget picks the longest word to hide, the first one on a tie.
func clozeTarget(line string) (run, bool) {
	best, found := run{}, false
	for _, r := range runs(line) {
		if utf8.RuneCountInString(r.text) > utf8.RuneCountInString(best.text) {
			best, found = r, true
		}
	}
	return best, found
}

// distractors returns up to want distinct wrong answers, same series first.
// Candidates that read the same as the answer or as each other are skipped.
func distractors(answer string, series string, pool []clipRow, want int, pick func(clipRow) []string) []string {
	seen := map[string]bool{normalize(answer): true}
	var same, other []string
	for _, c := range pool {
		for _, candidate := range pick(c) {
			key := normalize(candidate)
			if key == "" || seen[key] {
				continue
			}
			seen[key] = true
			if c.Series == series {
				same = append(same, candidate)
			} else {
				other = append(other, candidate)
			}
		}
	}
	out := append(same, other...)
	if len(out) > want {
		out = out[:want]
	}
	return out
}

func withAnswer(answer string, wrong []string, rng *rand.Rand) ([]string, int) {
	options := append([]string{answer}, wrong...)
	rng.Shuffle(len(options), func(i, j int) { options[i], options[j] = options[j], options[i] })
	for i, o := range options {
		if o == answer {
			return options, i
		}
	}
	return options, 0
}

// clipQuestion builds one question of the wanted type, or falls back to a
// listening question when the clip has no English line or no word to hide.
// ok is false when the pool is too small for even two choices.
func clipQuestion(c clipRow, kind string, pool []clipRow, rng *rand.Rand) (Question, bool) {
	q := Question{ID: c.ID, QuestionID: c.ID, Clip: c.media()}
	if english := c.english(); english != "" {
		q.Explanation = &english
	}
	if kind == ClipMeaning && c.english() != "" {
		wrong := distractors(c.english(), c.Series, pool, 3, func(o clipRow) []string {
			if o.ID == c.ID || o.english() == "" {
				return nil
			}
			return []string{o.english()}
		})
		if len(wrong) > 0 {
			q.QuestionType, q.QuestionText = ClipMeaning, c.Japanese
			q.Answers, q.CorrectIndex = withAnswer(c.english(), wrong, rng)
			line := c.Japanese
			q.Explanation = &line
			return q, true
		}
	}
	if kind == ClipCloze {
		if target, ok := clozeTarget(c.Japanese); ok {
			wrong := distractors(target.text, c.Series, pool, 3, func(o clipRow) []string {
				var words []string
				for _, r := range runs(o.Japanese) {
					if r.script == target.script && !strings.Contains(c.Japanese, r.text) {
						words = append(words, r.text)
					}
				}
				return words
			})
			if len(wrong) > 0 {
				q.QuestionType = ClipCloze
				q.QuestionText = strings.Replace(c.Japanese, target.text, clipBlank, 1)
				q.Answers, q.CorrectIndex = withAnswer(target.text, wrong, rng)
				return q, true
			}
		}
	}
	wrong := distractors(c.Japanese, c.Series, pool, 3, func(o clipRow) []string {
		if o.ID == c.ID {
			return nil
		}
		return []string{o.Japanese}
	})
	if len(wrong) == 0 {
		return Question{}, false
	}
	q.QuestionType, q.QuestionText = ClipListening, "Which line do you hear?"
	q.Answers, q.CorrectIndex = withAnswer(c.Japanese, wrong, rng)
	return q, true
}

// Mixed sets use each matching clip once and rotate between the available skills.
func buildClipQuestions(picks, pool []clipRow, questionType string, vocab clipVocabulary, rng *rand.Rand) []Question {
	rotation := []string{ClipListening, ClipCloze, ClipMeaning}
	if len(vocab.terms) > 0 {
		rotation = []string{ClipListening, ClipWordMeaning, ClipCloze, ClipMeaning, ClipReading}
	}
	familiarAsked := false
	out := make([]Question, 0, len(picks))
	for i, c := range picks {
		kind := questionType
		if kind == "all" {
			kind = rotation[i%len(rotation)]
			if !familiarAsked {
				if q, ok := vocab.question(c, ClipFamiliar, rng); ok {
					familiarAsked = true
					out = append(out, q)
					continue
				}
			}
			if wordMode(kind) || (kind == ClipMeaning && c.english() == "") {
				if kind == ClipMeaning {
					kind = ClipWordMeaning
				}
				if q, ok := vocab.question(c, kind, rng); ok {
					out = append(out, q)
					continue
				}
				kind = ClipListening
			}
		}
		q, ok := clipQuestion(c, kind, pool, rng)
		if !ok && questionType == "all" {
			q, ok = vocab.question(c, ClipWordMeaning, rng)
		}
		if ok && (questionType == "all" || q.QuestionType == questionType) {
			out = append(out, q)
		}
	}
	return out
}
