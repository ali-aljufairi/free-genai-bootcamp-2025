package quiz

import (
	"regexp"
	"slices"
	"strings"
)

// Source IDs from #138 and #140. Only adjust new sessions with the known
// prompt and answer text. Previously issued snapshots retain their own key.
func (q *Question) reviewGrammar() {
	var fragment, old, answer, reason string
	switch q.OriginalID {
	case 6945:
		fragment, old, answer = "どれも同じ品質だというなら", "安全性", "安い"
		reason = "にこしたことはない means that nothing is better. With quality equal, 安いにこしたことはない means the cheaper the better."
	case 9064:
		fragment, old, answer = "どうぞここでしばらく", "お待って", "お待ち"
		reason = "For a polite request, use お + verb stem + ください. 待つ becomes 待ち in お待ちください."
	case 6644:
		fragment, old, answer = "どんな学生生活を送るかはじっくり", "考える", "考える"
		reason = "に足る follows the dictionary form of a verb. 考えるに足る means worth thinking about."
	case 3947:
		fragment, old, answer = "帰れと言わんばかりの顔をされては", "帰らざるをえない", "帰らざるをえない"
		reason = "ざるをえない means to have no choice. With 帰る, use 帰ら + ざるをえない. Their expression leaves the speaker no choice but to go home."
	default:
		return
	}
	if !strings.Contains(q.QuestionText, fragment) || q.CorrectIndex < 0 || q.CorrectIndex >= len(q.Answers) {
		return
	}
	index := slices.Index(q.Answers, answer)
	if index < 0 || (q.Answers[q.CorrectIndex] != old && q.CorrectIndex != index) {
		return
	}
	if index != q.CorrectIndex || q.Explanation == nil || strings.TrimSpace(*q.Explanation) == "" {
		q.Explanation = &reason
	}
	q.CorrectIndex = index
}

// #131: legacy translations embed source positions in free text. Keep their
// original order until the source carries per-choice translations.
var numberedChoice = regexp.MustCompile(`[1-9][.．、)]|[①-⑨]`)

func (q *Question) numberedFeedback() bool {
	return q.Explanation != nil && numberedChoice.MatchString(*q.Explanation)
}
