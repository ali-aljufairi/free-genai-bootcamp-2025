package quiz

import "testing"

func TestReviewedKeys(t *testing.T) {
	for _, c := range []struct {
		id      int
		prompt  string
		answers []string
		wrong   int
		want    string
	}{
		{6945, "どれも同じ品質だというなら ＿ にこしたことはない。", []string{"価格", "安全性", "大きさ", "安い"}, 1, "安い"},
		{9064, "どうぞここでしばらく ＿ ください。", []string{"お待ちて", "お待ち", "お待って", "お待ちに"}, 2, "お待ち"},
		{6644, "どんな学生生活を送るかはじっくり ＿ に足る問題だ。", []string{"考える", "考えて"}, 0, "考える"},
		{3947, "帰れと言わんばかりの顔をされては", []string{"帰ろうとしない", "帰らざるをえない"}, 1, "帰らざるをえない"},
	} {
		q := Question{OriginalID: c.id, QuestionText: c.prompt, Answers: c.answers, CorrectIndex: c.wrong}
		q.reviewGrammar()
		for i := 0; i < 50; i++ {
			if q.Answers[q.CorrectIndex] != c.want || q.Explanation == nil {
				t.Fatal(c.id)
			}
			q.shuffle()
		}
	}
	text := "<div>1. finishing</div>"
	if !(&Question{Explanation: &text}).numberedFeedback() {
		t.Fatal("lost source order")
	}
}
