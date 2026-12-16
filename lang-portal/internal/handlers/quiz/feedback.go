package quiz

import (
	"html"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

type Feedback struct {
	Translation    string   `json:"translation,omitempty"`
	Glosses        []string `json:"glosses,omitempty"`
	Explanation    string   `json:"explanation,omitempty"`
	Structure      string   `json:"structure,omitempty"`
	GrammarPointID int64    `json:"grammar_point_id,omitempty"`
}

var (
	feedbackBreak = regexp.MustCompile(`(?i)<br\s*/?\s*>|</?(?:div|p|tr|li|blockquote)\b[^>]*>`)
	feedbackTag   = regexp.MustCompile(`<[^>]*>`)
	feedbackNote  = regexp.MustCompile(`(?i)\s*\(i\)$`)
	feedbackHead  = regexp.MustCompile(`(?i)^(translation|nghĩa|explanation|explanattion|information|phân tích|giải thích|lựa chọn đúng|câu hoàn chỉnh|cách đọc|structures?|grammar|cấu trúc)\s*(?:[:：;.]+\s*|$)`)
	numberedGloss = regexp.MustCompile(`^([1-9][0-9]*)[.)]\s*(.+)$`)
	staleKey      = regexp.MustCompile(`(?i)^(?:[=\-→>\s]+)?(?:the )?(?:correct answer is (?:option |choice )?[1-9][0-9]*|(?:answer|option|choice) [1-9][0-9]* is correct|「[1-9][0-9]*[^」]*」\s*is correct|[1-9][0-9]*\s*is correct)\.?$`)
	staleSuffix   = regexp.MustCompile(`(?i)\s*(?:=>|→)\s*(?:answer|option|choice) [1-9][0-9]*(?: is correct)?\.?$`)
	questionBlank = regexp.MustCompile(`[_＿]+`)
)

func parseFeedback(source *string, choices int) *Feedback {
	result := &Feedback{}
	if source == nil {
		return result
	}

	var intro, explanation, structure []string
	section := &intro
	hasDivider := false
	raw := feedbackBreak.ReplaceAllString(*source, "\n")
	raw = html.UnescapeString(feedbackTag.ReplaceAllString(raw, ""))
	raw = strings.ReplaceAll(raw, "###", "\n###\n")
	for _, line := range strings.Split(raw, "\n") {
		line = strings.TrimSpace(strings.ReplaceAll(line, "■", ""))
		line = strings.TrimSpace(feedbackNote.ReplaceAllString(line, ""))
		if line == "###" {
			section = &explanation
			hasDivider = true
			continue
		}
		if heading := feedbackHead.FindStringSubmatch(line); heading != nil {
			switch strings.ToLower(heading[1]) {
			case "translation", "nghĩa":
				result.Translation = strings.TrimSpace(strings.TrimPrefix(line, heading[0]))
				continue
			case "structure", "structures", "grammar", "cấu trúc":
				section = &structure
				hasDivider = true
			case "cách đọc":
				continue
			default:
				section = &explanation
				hasDivider = true
			}
			line = strings.TrimSpace(strings.TrimPrefix(line, heading[0]))
		}
		if line != "" && !staleKey.MatchString(line) {
			*section = append(*section, staleSuffix.ReplaceAllString(line, ""))
		}
	}

	// An imported choice list follows the source answer order. Require a
	// complete run of labels before attaching glosses to choice positions.
	for start := 0; choices >= 2 && start+choices <= len(intro); start++ {
		var glosses []string
		for i, line := range intro[start : start+choices] {
			item := numberedGloss.FindStringSubmatch(line)
			if item == nil || item[1] != strconv.Itoa(i+1) {
				break
			}
			glosses = append(glosses, item[2])
		}
		if len(glosses) == choices {
			result.Glosses = glosses
			if result.Translation == "" {
				result.Translation = strings.Join(intro[:start], "\n")
			}
			intro = intro[start+choices:]
			break
		}
	}
	if hasDivider && result.Translation == "" && len(result.Glosses) == 0 {
		result.Translation = strings.Join(intro, "\n")
		intro = nil
	}
	result.Explanation = strings.Join(append(intro, explanation...), "\n")
	result.Structure = strings.Join(structure, "\n")
	return result
}

type grammarPoint struct {
	ID       int64
	BaseForm string
	Level    string
}

func (q *Question) referenceKeys() []string {
	if q.GrammarKey != "" {
		return []string{q.GrammarKey}
	}
	if q.Feedback.Explanation != "" {
		return nil
	}
	// A point can be the suffix of the correct choice or immediately
	// follow a blank. Skip very short matches such as common particles.
	var keys []string
	answer := []rune(strings.TrimSpace(q.Answers[q.CorrectIndex]))
	parts := questionBlank.Split(q.QuestionText, 2)
	var tail []rune
	if len(parts) == 2 {
		tail = []rune(strings.TrimSpace(parts[1]))
	}
	for n := 3; n <= min(16, max(len(answer), len(tail))); n++ {
		if n <= len(answer) {
			keys = append(keys, string(answer[len(answer)-n:]))
		}
		if n <= len(tail) {
			keys = append(keys, string(tail[:n]))
		}
	}
	return keys
}

func (q *Question) linkGrammarPoint(points []grammarPoint) {
	keys := q.referenceKeys()
	best, id := 0, int64(0)
	for _, point := range points {
		if q.GrammarKey == "" && point.Level != "N"+strconv.Itoa(q.Level) {
			continue
		}
		for _, key := range keys {
			if key == point.BaseForm {
				if n := utf8.RuneCountInString(key); n > best {
					best, id = n, point.ID
				} else if n == best && id != point.ID {
					id = 0
				}
				break
			}
		}
	}
	q.Feedback.GrammarPointID = id
}
