package quiz

import (
	"math/rand/v2"
	"slices"
	"strings"
	"testing"
)

func ptr[T any](v T) *T { return &v }

func clipFixture() []clipRow {
	return []clipRow{
		{ID: 1, Series: "Detective Conan", Title: "Kid vs. Hakuba", Season: ptr(34), Episode: ptr(8), StartMS: 1000, EndMS: 3500, Japanese: "真実はいつもひとつ！", English: ptr("There is only one truth!"), MediaURL: "https://clips.example.test/1.mp4"},
		{ID: 2, Series: "Detective Conan", Title: "Kid vs. Hakuba", StartMS: 5000, EndMS: 7000, Japanese: "怪盗キッドが現れた。", English: ptr("Kaito Kid has appeared."), MediaURL: "https://clips.example.test/2.mp4"},
		{ID: 3, Series: "Detective Conan", Title: "Kid vs. Hakuba", StartMS: 9000, EndMS: 11000, Japanese: "警察を呼んでください。", MediaURL: "https://clips.example.test/3.mp4"},
		{ID: 4, Series: "Frieren", Title: "Episode 1", StartMS: 0, EndMS: 2000, Japanese: "魔法はイメージの世界だ。", English: ptr("Magic is a world of imagination."), MediaURL: "https://clips.example.test/4.mp4"},
		{ID: 5, Series: "Frieren", Title: "Episode 1", StartMS: 0, EndMS: 2000, Japanese: "真実は いつも ひとつ", MediaURL: "https://clips.example.test/5.mp4"},
	}
}

func rng() *rand.Rand { return rand.New(rand.NewPCG(1, 2)) }

func checkChoice(t *testing.T, q Question, answer string) {
	t.Helper()
	if len(q.Answers) < 2 || q.CorrectIndex < 0 || q.CorrectIndex >= len(q.Answers) || q.Answers[q.CorrectIndex] != answer {
		t.Fatalf("answer %q not at correct index: %+v", answer, q)
	}
	seen := map[string]bool{}
	for _, a := range q.Answers {
		if seen[normalize(a)] {
			t.Fatalf("repeated choice %q in %v", a, q.Answers)
		}
		seen[normalize(a)] = true
	}
}

func TestListeningQuestionSkipsSameLineAndPrefersSeries(t *testing.T) {
	pool := clipFixture()
	q, ok := clipQuestion(pool[0], ClipListening, pool, rng())
	if !ok || q.QuestionType != ClipListening || q.ID != 1 || q.Clip == nil {
		t.Fatalf("unexpected question %+v", q)
	}
	checkChoice(t, q, "真実はいつもひとつ！")
	// Clip 5 reads the same once spacing and punctuation are ignored.
	if slices.Contains(q.Answers, "真実は いつも ひとつ") {
		t.Fatalf("a choice repeats the answer: %v", q.Answers)
	}
	if q.Answers[0] != "真実はいつもひとつ！" && !slices.Contains(q.Answers, "怪盗キッドが現れた。") {
		t.Fatalf("same-series lines should come first: %v", q.Answers)
	}
	if q.Clip.Episode != "S34E08" || q.Clip.DurationMS != 2500 {
		t.Fatalf("unexpected media %+v", q.Clip)
	}
	if q.Explanation == nil || *q.Explanation != "There is only one truth!" {
		t.Fatalf("expected the English line as explanation, got %v", q.Explanation)
	}
}

func TestClozeHidesLongestWord(t *testing.T) {
	pool := clipFixture()
	q, ok := clipQuestion(pool[1], ClipCloze, pool, rng())
	if !ok || q.QuestionType != ClipCloze {
		t.Fatalf("unexpected question %+v", q)
	}
	if q.QuestionText != "怪盗"+clipBlank+"が現れた。" {
		t.Fatalf("unexpected cloze text %q", q.QuestionText)
	}
	checkChoice(t, q, "キッド")
	for _, a := range q.Answers {
		if a != "キッド" && strings.Contains(pool[1].Japanese, a) {
			t.Fatalf("distractor %q appears in the line", a)
		}
	}
}

func TestMeaningFallsBackToListeningWithoutEnglish(t *testing.T) {
	pool := clipFixture()
	q, ok := clipQuestion(pool[2], ClipMeaning, pool, rng())
	if !ok || q.QuestionType != ClipListening {
		t.Fatalf("expected listening fallback, got %+v", q)
	}
	m, ok := clipQuestion(pool[0], ClipMeaning, pool, rng())
	if !ok || m.QuestionType != ClipMeaning || m.QuestionText != pool[0].Japanese {
		t.Fatalf("unexpected meaning question %+v", m)
	}
	checkChoice(t, m, "There is only one truth!")
}

func TestTooSmallPoolGivesNoQuestion(t *testing.T) {
	only := clipFixture()[:1]
	if _, ok := clipQuestion(only[0], ClipListening, only, rng()); ok {
		t.Fatal("a single clip cannot make a multiple-choice question")
	}
}

func TestAllRotatesTypes(t *testing.T) {
	pool := clipFixture()
	got := buildClipQuestions(pool[:3], pool, "all", clipVocabulary{}, rng())
	if len(got) != 3 {
		t.Fatalf("want 3 questions, got %d", len(got))
	}
	types := []string{got[0].QuestionType, got[1].QuestionType, got[2].QuestionType}
	// Clip 3 has no English, so its meaning question falls back to listening.
	if !slices.Equal(types, []string{ClipListening, ClipCloze, ClipListening}) {
		t.Fatalf("unexpected rotation %v", types)
	}
}

func TestRuns(t *testing.T) {
	got := runs("今日はコーヒーを飲みます。日本")
	want := []run{{"今日", scriptKanji}, {"コーヒー", scriptKatakana}, {"日本", scriptKanji}}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestClipConfigValidation(t *testing.T) {
	ok := Config{QuestionType: "all", QuestionCount: 10}
	if err := ok.validate(Clips); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []Config{
		{QuestionType: "all", QuestionCount: 10, Level: 3},
		{QuestionType: "grammar_choice", QuestionCount: 10},
		{QuestionType: "all", QuestionCount: 0},
		{QuestionType: "all", QuestionCount: 10, Series: strings.Repeat("あ", 201)},
	} {
		if bad.validate(Clips) == nil {
			t.Fatalf("expected %+v to be rejected", bad)
		}
	}
	if (Config{Level: 5, QuestionType: "all", QuestionCount: 5, Series: "x"}).validate(Grammar) == nil {
		t.Fatal("grammar sets must not take a series")
	}
}

func TestClipMediaKinds(t *testing.T) {
	video := clipRow{Source: "jellyfin", Series: "Frieren", Title: "Episode 1", Season: ptr(1), Episode: ptr(2), StartMS: 61000, EndMS: 63500, MediaURL: "https://media.example.test/Sorami/Clips/a.mp4"}
	m := video.media()
	if m.Kind != ClipVideo || m.StartMS != 0 || m.EndMS != 0 || m.DurationMS != 2500 || m.Episode != "S01E02" {
		t.Fatalf("video media = %+v", m)
	}
	moment := clipRow{Source: "youtube", Series: "YouTube", Title: "From 1:01", StartMS: 61000, EndMS: 63500, MediaURL: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"}
	m = moment.media()
	if m.Kind != ClipYouTube || m.StartMS != 61000 || m.EndMS != 63500 || m.URL != moment.MediaURL {
		t.Fatalf("youtube media = %+v", m)
	}
}

func TestClipWordsRequireExactUnambiguousMatches(t *testing.T) {
	rows := []clipWord{
		{Term: "学校", Kana: "がっこう", English: "school"},
		{Term: "学校", Kana: "がっこう", English: "school", Familiar: true},
		{Term: "市場", Kana: "いちば", English: "market"},
		{Term: "市場", Kana: "しじょう", English: "market"},
		{Term: "市場", Kana: "いちば", English: "market"},
		{Term: "ホテル", Kana: "ホテル", English: "hotel"},
	}
	vocab := clipVocabulary{terms: dictionary(rows), choices: []clipWord{
		{Term: "学校", Kana: "がっこう", English: "school"},
		{Term: "高校", Kana: "こうこう", English: "high school"},
		{Term: "先生", Kana: "せんせい", English: "teacher"},
		{Term: "教師", Kana: "きょうし", English: "teacher"},
		{Term: "天気", Kana: "てんき", English: "weather"},
	}}
	c := clipRow{ID: 21, Japanese: "学校の先生に会った", Transcribed: true}
	if _, ok := vocab.target("小学校で", ClipFamiliar); ok {
		t.Fatal("matched part of a compound")
	}
	if _, ok := vocab.target("市場に行く", ClipReading); ok {
		t.Fatal("accepted a spelling with several readings")
	}
	if _, ok := vocab.target("ホテルです", ClipReading); ok {
		t.Fatal("answer was already in kana")
	}
	if _, ok := vocab.target("ホテルです", ClipFamiliar); ok {
		t.Fatal("invented familiarity")
	}
	for kind, answer := range map[string]string{ClipFamiliar: "学校", ClipReading: "がっこう", ClipWordMeaning: "school"} {
		q, ok := vocab.question(c, kind, rng())
		if !ok || q.QuestionType != kind || q.ID != 21 || q.Clip == nil || !q.Clip.Transcribed || q.Explanation == nil || !strings.Contains(*q.Explanation, "がっこう") {
			t.Fatalf("missing word question %s", kind)
		}
		checkChoice(t, q, answer)
		if slices.Contains(q.Answers, "先生") || slices.Contains(q.Answers, "high school") {
			t.Fatal("ambiguous alternative")
		}
		if err := (Config{QuestionType: kind, QuestionCount: 5}).validate(Clips); err != nil {
			t.Fatal(err)
		}
	}
	mixed := buildClipQuestions([]clipRow{c}, nil, "all", vocab, rng())
	if len(mixed) != 1 || mixed[0].QuestionType != ClipFamiliar {
		t.Fatal("mixed set ignored practiced vocabulary")
	}
	if got := buildClipQuestions([]clipRow{c}, clipFixture(), ClipMeaning, vocab, rng()); len(got) != 0 {
		t.Fatal("substituted another question for an unavailable translation")
	}
}
