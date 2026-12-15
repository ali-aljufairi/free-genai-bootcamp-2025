package quiz

import (
	"math/rand/v2"
	"reflect"
	"strings"
	"testing"
)

func TestShuffledFeedbackKeepsGlossesWithChoices(t *testing.T) {
	source := "<div>I'll write a letter after finishing my homework. (i)</div>" +
		"<div>1. finishing</div><div>2. do</div><div>3. doing</div><div>4. not finish</div>" +
		"<div>###</div><p>■Explanation:</p><p>Use the past form before あとで.</p>" +
		"<div>=&gt;「1した」 is correct</div><div>■Structure:</div><div>Vた + あとで</div>"
	q := Question{
		Answers: []string{"した", "する", "して", "しない"}, CorrectIndex: 0, Explanation: &source,
	}
	q.prepare(true, rand.New(rand.NewPCG(1, 2)).Shuffle)
	if reflect.DeepEqual(q.Answers, []string{"した", "する", "して", "しない"}) {
		t.Fatal("fixed seed did not move any answers")
	}
	glosses := map[string]string{"した": "finishing", "する": "do", "して": "doing", "しない": "not finish"}
	for i, answer := range q.Answers {
		if q.Feedback.Glosses[i] != glosses[answer] {
			t.Fatalf("%s got gloss %q", answer, q.Feedback.Glosses[i])
		}
	}
	if q.Answers[q.CorrectIndex] != "した" ||
		q.Feedback.Translation != "I'll write a letter after finishing my homework." ||
		q.Feedback.Explanation != "Use the past form before あとで." ||
		q.Feedback.Structure != "Vた + あとで" {
		t.Fatalf("incorrect feedback: %+v, answers: %v", q.Feedback, q.Answers)
	}
}

func TestReadingAndVietnameseFeedback(t *testing.T) {
	for _, tc := range []struct {
		source, translation, explanation string
	}{
		{"Which museum? (i)<div>1. First</div><div>2. Second</div><p>###</p><p>Information:</p><p>日曜は休みです。</p>",
			"Which museum?", "日曜は休みです。"},
		{"Nghĩa: Sau khi làm bài.<br>###<br>PHÂN TÍCH<br>Dùng thể た.<br>LỰA CHỌN ĐÚNG<br>した",
			"Sau khi làm bài.", "Dùng thể た.\nした"},
	} {
		f := parseFeedback(&tc.source, 2)
		if f.Translation != tc.translation || f.Explanation != tc.explanation {
			t.Fatalf("unexpected feedback: %+v", f)
		}
	}
	broken := "Question\n1. First\n3. Third\n###\nExplanation:\nUse the first answer."
	if f := parseFeedback(&broken, 2); len(f.Glosses) != 0 || !strings.Contains(f.Explanation, "Use the first answer.") {
		t.Fatalf("mismatched labels became glosses: %+v", f)
	}
}

func TestGrammarReferenceUsesLongestUnambiguousPoint(t *testing.T) {
	q := Question{QuestionText: "これは ＿ に足る問題です。", Level: 2, Answers: []string{"考える", "考えた"}}
	q.prepare(false, nil)
	points := []grammarPoint{{ID: 1, BaseForm: "に足る", Level: "N1"}, {ID: 2, BaseForm: "考える", Level: "N2"}}
	q.GrammarKey = "に足る"
	q.linkGrammarPoint(points)
	if q.Feedback.GrammarPointID != 1 {
		t.Fatalf("grammar link = %d", q.Feedback.GrammarPointID)
	}
	q.GrammarKey = ""
	points = append(points, grammarPoint{ID: 3, BaseForm: "考える", Level: "N2"})
	q.linkGrammarPoint(points)
	if q.Feedback.GrammarPointID != 0 {
		t.Fatalf("ambiguous grammar link = %d", q.Feedback.GrammarPointID)
	}
}
