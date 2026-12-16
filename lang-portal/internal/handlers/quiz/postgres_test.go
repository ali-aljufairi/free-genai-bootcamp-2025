//go:build quiz_postgres

package quiz

import (
	"crypto/rand"
	"errors"
	randv2 "math/rand/v2"
	"os"
	"os/exec"
	"reflect"
	"strings"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func postgresFixture(t *testing.T) *gorm.DB {
	t.Helper()
	password := rand.Text()
	command := exec.Command("docker", "run", "--pull=never", "--rm", "--detach",
		"--tmpfs", "/var/lib/postgresql/data", "--publish", "127.0.0.1::5432",
		"--env", "POSTGRES_PASSWORD", "postgres:17-alpine")
	command.Env = append(os.Environ(), "POSTGRES_PASSWORD="+password)
	out, err := command.Output()
	if err != nil {
		t.Fatalf("cannot start disposable PostgreSQL (is postgres:17-alpine cached?): %v", err)
	}
	id := strings.TrimSpace(string(out))
	t.Cleanup(func() {
		if err := exec.Command("docker", "rm", "--force", id).Run(); err != nil {
			t.Error(err)
		}
	})
	endpoint, err := exec.Command("docker", "port", id, "5432/tcp").Output()
	if err != nil {
		t.Fatal(err)
	}
	addr := strings.TrimSpace(string(endpoint))
	if !strings.HasPrefix(addr, "127.0.0.1:") {
		t.Fatalf("unexpected Docker port %q", addr)
	}
	for attempt := 0; attempt < 60; attempt++ {
		if exec.Command("docker", "exec", id, "pg_isready", "-U", "postgres", "-h", "127.0.0.1").Run() == nil {
			break
		}
		time.Sleep(150 * time.Millisecond)
	}
	db, err := gorm.Open(postgres.Open("postgres://postgres:"+password+"@"+addr+"/postgres?sslmode=disable"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal("could not connect to disposable PostgreSQL")
	}
	pool, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { pool.Close() })
	sql(t, db, "CREATE TABLE units(id int PRIMARY KEY); CREATE TABLE kanji(id int PRIMARY KEY); CREATE TABLE words(id int PRIMARY KEY, kanji text, kana text, english text); CREATE TABLE grammar_points(id int PRIMARY KEY, base_form text, level text);")
	for _, name := range []string{"00002_enums", "00003_users_rbac", "00005_jlpt_system", "00006_learning_progress", "00008_core_functions", "00035_add_reading_to_review_item_enum", "00037_quiz_question_progress"} {
		applyMigration(t, db, name)
	}
	sql(t, db, `
        INSERT INTO users(id,clerk_id,email) VALUES (1,'test_a','a@example.test'),(2,'test_b','b@example.test');
        INSERT INTO jlpt_questions(id,original_id,title,level,tag,kind,raw_data)
        VALUES (11,11,'A',5,'grammar','grammar_choice','{}'),
               (12,12,'B',5,'grammar','passage_grammar','{"general":{"txt_read":"日本語"}}'),
               (13,13,'C',4,'grammar','grammar_choice','{}'),
               (14,14,'D',5,'read','short_passage','{}');
        INSERT INTO jlpt_grammar_questions(id,question_id,question_type,question_text,answers,correct_answer_index)
        VALUES (417,11,'grammar_choice','one','["空","山","海"]',0),
               (932,12,'passage_grammar','two','["猫","鳥","星"]',1),
               (721,13,'grammar_choice','three','["猫","鳥"]',1);
        INSERT INTO jlpt_reading_questions(id,question_id,question_type,question_text,passage,answers,correct_answer_index)
        VALUES (417,14,'short_passage','one','読む','["手","足"]',0);
        INSERT INTO progress(user_id,item_type,item_id,seen_cnt,correct_cnt,next_due)
        VALUES (1,'grammar',417,5,5,NOW()-INTERVAL '2 days'),(1,'reading',417,4,3,NOW()-INTERVAL '1 day');
    `)
	return db
}

func applyMigration(t *testing.T, db *gorm.DB, name string) {
	t.Helper()
	data, err := os.ReadFile("../../database/migrations/" + name + ".sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(data), "-- +goose Down")
	up, _, _ = strings.Cut(up, "-- Create function to get items due for review")
	sql(t, db, up)
}

func sql(t *testing.T, db *gorm.DB, statement string, args ...any) {
	t.Helper()
	if err := db.Exec(statement, args...).Error; err != nil {
		t.Fatal(err)
	}
}

func checkCount(t *testing.T, db *gorm.DB, want int, query string, args ...any) {
	t.Helper()
	var got int
	if err := db.Raw(query, args...).Scan(&got).Error; err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("%s returned %d, want %d", query, got, want)
	}
}

func TestEditorialMigrationsAndIssuedFeedback(t *testing.T) {
	db := postgresFixture(t)
	sql(t, db, `
        INSERT INTO jlpt_questions (id, original_id, title, level, tag, kind, correct_answers, raw_data) VALUES
            (30, 6945, 'Price', 2, 'grammar', 'grammar_choice', ARRAY[1], '{}'),
            (31, 6584, 'Leave', 2, 'grammar', 'grammar_choice', ARRAY[3], '{}'),
            (32, 6644, 'Think', 2, 'grammar', 'grammar_choice', ARRAY[0], '{}'),
            (33, 16397, 'Plants', 3, 'read', 'medium_passage', ARRAY[0,0,0],
             jsonb_build_object('general', jsonb_build_object('txt_read',
             '<p>わたしたちは、むかしから、①植物(しょくぶつ)のかおりを楽しんできました。たとえば、ネギやシソなどかおりの強い葉を、料理のやくみとして使います。おかしのかおりづけや、香水の原料(げんりょう)としても、植物を使ってきました。</p><p>②これらの成分を③たくみに利用してきました。</p>'))),
            (34, 16364, 'Notice', 3, 'read', 'short_passage', ARRAY[2],
             '{"general":{"txt_read":"<p>旧正月（テト)のVIETJOベトナムニュース休業日のお知らせ</p><p>2018年2月9日（土）～ 2018年2月17日（日）</p>"}}'),
            (35, 9999, 'Different price question', 2, 'grammar', 'grammar_choice', ARRAY[1], '{}');
        INSERT INTO jlpt_grammar_questions (id, question_id, question_type, question_text, answers, correct_answer_index) VALUES
            (30, 30, 'grammar_choice', ' どれも同じ品質だというなら ＿ にこしたことはない。', '["価格","安全性","大きさ","安い"]', 1),
            (31, 31, 'grammar_choice', ' 早く帰れと言わんばかりの顔をされては、 ＿ 。', '["帰らないようだ","帰ることはない","帰るまでもない","帰らざるをえない"]', 3),
            (32, 32, 'grammar_choice', ' どんな学生生活を送るかはじっくり ＿ に足る問題だ。', '["考える","考えて","考えた","考えよう"]', 0),
            (35, 35, 'grammar_choice', ' どれも同じ品質だというなら ＿ にこしたことはない。', '["価格","安全性","大きさ","安い"]', 1);
        INSERT INTO jlpt_reading_questions (id, question_id, question_type, question_text, passage, answers, correct_answer_index) VALUES
            (33, 33, 'medium_passage', '「①植物のかおりを楽しんできました」とあるが、その楽しみかたはどれか。', 'Old plants passage',
             '["料理のやくみとして使う","おかしのあじつけに使う","香水の成分にする","ネギやシソの料理のやくみとして使う"]', 0),
            (34, 34, 'short_passage', 'このメールからわかることは何か。', 'Old notice',
             '["ベトナムの旧正月の始まりと終わり。","VIETJTOの営業時間。","旧正月の時に返信方法のお知らせ。","VIETJTOは日越の会社だ。"]', 2);
        INSERT INTO grammar_points (id, base_form, level) VALUES (1, 'ざるを得ない', 'N2'), (2, 'に足る', 'N1');
    `)
	for _, name := range []string{"00050_correct_n2_grammar_key", "00051_explain_two_n2_grammar_items", "00052_clarify_two_n3_reading_items"} {
		applyMigration(t, db, name)
		applyMigration(t, db, name)
	}
	checkCount(t, db, 1, "SELECT count(*) FROM jlpt_questions WHERE id=30 AND correct_answers=ARRAY[3]")
	checkCount(t, db, 1, "SELECT count(*) FROM jlpt_questions WHERE id=34 AND correct_answers=ARRAY[0]")

	picks, err := questions(db, Grammar, 1, Config{Level: 2, QuestionType: "all", QuestionCount: 10})
	if err != nil || len(picks) != 4 {
		t.Fatalf("got %d grammar questions: %v", len(picks), err)
	}
	permute := randv2.New(randv2.NewPCG(1, 2)).Shuffle
	want := map[int64]string{30: "安い", 31: "帰らざるをえない", 32: "考える", 35: "安全性"}
	for _, q := range picks {
		for i := 0; i < 10; i++ {
			q.shuffle(permute)
			if q.Answers[q.CorrectIndex] != want[q.ID] {
				t.Fatalf("question %d lost the answer key: %v", q.ID, q.Answers)
			}
		}
		if q.ID == 31 || q.ID == 32 {
			if q.Feedback.GrammarPointID != q.ID-30 || q.Feedback.Translation == "" ||
				q.Feedback.Explanation == "" || q.Feedback.Structure == "" {
				t.Fatalf("question %d has incomplete feedback: %+v", q.ID, q.Feedback)
			}
		}
	}
	picks, err = questions(db, Reading, 1, Config{Level: 3, QuestionType: "all", QuestionCount: 10, ShuffleOptions: true})
	if err != nil || len(picks) != 2 {
		t.Fatalf("got %d reading questions: %v", len(picks), err)
	}
	want = map[int64]string{33: "やくみとして使う", 34: "2月21日（水）から"}
	for _, q := range picks {
		if q.Answers[q.CorrectIndex] != want[q.ID] || len(q.Feedback.Glosses) != 4 {
			t.Fatalf("question %d has incorrect choices or glosses: %v, %+v", q.ID, q.Answers, q.Feedback)
		}
		if q.ID == 33 && (!strings.Contains(*q.Passage, "料理にかおりを加えるために") || !strings.Contains(*q.Passage, "②これらの成分")) {
			t.Fatalf("plant passage has incorrect context: %s", *q.Passage)
		}
		if q.ID == 34 && (!strings.Contains(*q.Passage, "2月14日（水）から2月20日（火）まで") ||
			!strings.Contains(*q.Passage, "2月21日（水）に営業を再開") || strings.Contains(*q.Passage, "2月9日")) {
			t.Fatalf("holiday passage has incorrect dates: %s", *q.Passage)
		}
	}
}

func TestReadingPassagesBeforeAndAfterBackfill(t *testing.T) {
	db := postgresFixture(t)
	sql(t, db, `
		INSERT INTO jlpt_questions(id,original_id,title,level,tag,kind,raw_data) VALUES
			(15,15,'Fresh',5,'read','short_passage','{"general":{"txt_read":"<p>空は青い。</p>","text_read_en":"The sky is blue."}}'),
			(16,16,'Missing',5,'read','short_passage','{}'),
			(17,17,'Blank',5,'read','short_passage','{"general":{"txt_read":"  ","text_read_en":"A story about 日本."}}'),
			(18,18,'Image',5,'read','short_passage','{"general":{"txt_read":"<img alt=語>"}}'),
			(19,19,'No answer',5,'read','short_passage','{"general":{"txt_read":"あした"}}');
		INSERT INTO jlpt_reading_questions(id,question_id,question_type,question_text,passage,answers,correct_answer_index) VALUES
			(418,15,'short_passage','空の色は？','The sky is blue.','["青","赤"]',0),
			(419,16,'short_passage','one','Reading Passage','["青","赤"]',0),
			(420,17,'short_passage','two','A story about 日本.','["青","赤"]',0),
			(421,18,'short_passage','three','English only','["青","赤"]',0),
			(422,19,'short_passage','four','Tomorrow','["青"," "]',0);
		INSERT INTO progress(user_id,item_type,item_id,next_due) VALUES
			(1,'reading_question',419,NOW()-INTERVAL '2 days'),
			(1,'reading_question',418,NOW()-INTERVAL '1 day');
	`)
	config := Config{Level: 5, QuestionType: "all", QuestionCount: 10}
	for _, stage := range []string{"fresh", "backfilled"} {
		if stage == "backfilled" {
			applyMigration(t, db, "00022_safe_json_extraction")
			applyMigration(t, db, "00036_update_reading_passages_to_japanese")
			checkCount(t, db, 1, `SELECT count(*) FROM jlpt_reading_questions WHERE id=418 AND passage='<p>空は青い。</p>'`)
		}
		picks, err := questions(db, Reading, 1, config)
		if err != nil {
			t.Fatal(err)
		}
		got := map[int64]string{}
		for _, q := range picks {
			if q.Passage == nil {
				t.Fatalf("%s: missing text for %d", stage, q.ID)
			}
			got[q.ID] = *q.Passage
		}
		if !reflect.DeepEqual(got, map[int64]string{417: "読む", 418: "<p>空は青い。</p>"}) {
			t.Fatalf("%s: unexpected passages %v", stage, got)
		}
	}
	config.UseSRS = true
	config.QuestionCount = 1
	due, err := questions(db, Reading, 1, config)
	if err != nil || len(due) != 1 || due[0].ID != 418 {
		t.Fatalf("invalid passage consumed the review slot: %+v, %v", due, err)
	}
}

func TestAmbiguousChoicesStayOutOfNewSessions(t *testing.T) {
	db := postgresFixture(t)
	config := Config{Level: 4, QuestionType: "all", QuestionCount: 1, ShuffleOptions: true}
	issued, err := start(db, Grammar, 1, config)
	if err != nil || len(issued.Questions) != 1 || issued.Questions[0].ID != 721 {
		t.Fatalf("issue original question: %+v, %v", issued, err)
	}
	original := issued.Questions[0]
	sql(t, db, `
		UPDATE jlpt_grammar_questions SET answers = '["鳥","鳥"]' WHERE id = 721;
		INSERT INTO jlpt_questions(id,original_id,title,level,tag,kind,raw_data)
		SELECT id,id,'Fixture',4,'grammar','grammar_choice','{}' FROM generate_series(50,55) id;
		INSERT INTO jlpt_grammar_questions(id,question_id,question_type,question_text,answers,correct_answer_index) VALUES
			(50,50,'grammar_choice','Duplicate distractor','["山","空　の色"," <b>空</b>\tの色 "]',0),
			(51,51,'grammar_choice','Blank','["山","\u3000\t\n"]',0),
			(52,52,'grammar_choice','Bad key','["山","川"]',2),
			(53,53,'grammar_choice','Non-string','["山",null]',0),
			(54,54,'grammar_choice','Valid A','["山","川","空"]',2),
			(55,55,'grammar_choice','Valid B','["本","紙","手"]',1);
		INSERT INTO progress(user_id,item_type,item_id,next_due)
		SELECT 1,'grammar_question',id,now()-interval '2 days'
		FROM jlpt_grammar_questions WHERE id IN (721,50,51,52,53);
		INSERT INTO progress(user_id,item_type,item_id,next_due) VALUES
			(1,'grammar_question',54,now()-interval '1 day'),
			(2,'grammar_question',55,now()-interval '1 day'),
			(2,'grammar_question',50,now()-interval '3 days');
	`)
	config.QuestionCount = 10
	practice, err := questions(db, Grammar, 1, config)
	if err != nil || len(practice) != 2 {
		t.Fatalf("practice picks: %+v, %v", practice, err)
	}
	want := map[int64]string{54: "空", 55: "紙"}
	for _, q := range practice {
		if q.Answers[q.CorrectIndex] != want[q.ID] {
			t.Fatalf("unexpected question or shuffled key: %+v", q)
		}
	}
	config.QuestionCount, config.UseSRS = 1, true
	for user, id := range map[int64]int64{1: 54, 2: 55} {
		due, err := questions(db, Grammar, user, config)
		if err != nil || len(due) != 1 || due[0].ID != id {
			t.Fatalf("learner %d review picks: %+v, %v", user, due, err)
		}
	}
	submission := Submission{SessionID: issued.ID, Answers: []Answer{choice(original.ID, original.CorrectIndex)}}
	if _, err := submit(db, Grammar, 2, submission); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("another learner submitted the issued quiz: %v", err)
	}
	result, err := submit(db, Grammar, 1, submission)
	if err != nil || result.Score != 1 {
		t.Fatalf("could not grade the original snapshot: %+v, %v", result, err)
	}
	checkCount(t, db, 1, "SELECT count(*) FROM progress WHERE user_id=1 AND item_type='grammar_question' AND item_id=721 AND correct_cnt=1")
}

func TestPostgresQuizLifecycle(t *testing.T) {
	db := postgresFixture(t)
	config := Config{Level: 5, QuestionType: "all", QuestionCount: 2, ShuffleOptions: true}
	issued, err := start(db, Grammar, 1, config)
	if err != nil {
		t.Fatal(err)
	}
	if issued.ID <= 0 || len(issued.Questions) != 2 {
		t.Fatalf("invalid start %+v", issued)
	}
	submission := Submission{SessionID: issued.ID}
	for _, q := range issued.Questions {
		switch q.ID {
		case 417:
			if q.Answers[q.CorrectIndex] != "空" {
				t.Fatal("wrong answer key")
			}
			submission.Answers = append(submission.Answers, choice(q.ID, q.CorrectIndex))
		case 932:
			if q.Passage == nil || *q.Passage != "日本語" || q.Answers[q.CorrectIndex] != "鳥" {
				t.Fatalf("wrong passage or answer key %+v", q)
			}
			submission.Answers = append(submission.Answers, choice(q.ID, (q.CorrectIndex+1)%len(q.Answers)))
		default:
			t.Fatalf("wrong item %d", q.ID)
		}
	}
	sql(t, db, `UPDATE jlpt_grammar_questions SET answers='["changed","other"]', correct_answer_index=1 WHERE id=417`)
	if _, err = submit(db, Grammar, 2, submission); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("another learner: %v", err)
	}
	if _, err = submit(db, Reading, 1, submission); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("wrong kind: %v", err)
	}
	sql(t, db, "ALTER TABLE progress ADD CONSTRAINT reject_second CHECK (item_id<>932)")
	if _, err = submit(db, Grammar, 1, submission); err == nil || !strings.Contains(err.Error(), "reject_second") {
		t.Fatalf("expected injected error, got %v", err)
	}
	checkCount(t, db, 0, "SELECT count(*) FROM progress WHERE item_type='grammar_question'")
	checkCount(t, db, 0, "SELECT count(*) FROM enhanced_study_sessions WHERE ended_at IS NOT NULL OR notes->'result' IS NOT NULL")
	sql(t, db, "ALTER TABLE progress DROP CONSTRAINT reject_second")

	type attempt struct {
		result *Result
		err    error
	}
	out := make(chan attempt, 4)
	for range cap(out) {
		go func() {
			result, err := submit(db, Grammar, 1, submission)
			out <- attempt{result, err}
		}()
	}
	var first *Result
	for range cap(out) {
		got := <-out
		if got.err != nil {
			t.Fatal(got.err)
		}
		if first == nil {
			first = got.result
		}
		if first.Score != 1 || first.Total != 2 || !reflect.DeepEqual(first, got.result) {
			t.Fatalf("inconsistent grade %v / %v", first, got.result)
		}
	}
	checkCount(t, db, 2, "SELECT count(*) FROM progress WHERE item_type='grammar_question' AND seen_cnt=1 AND ((item_id=417 AND correct_cnt=1) OR (item_id=932 AND correct_cnt=0))")
	checkCount(t, db, 5, "SELECT seen_cnt FROM progress WHERE item_type='grammar' AND item_id=417")
	checkCount(t, db, 1, "SELECT count(*) FROM enhanced_study_sessions WHERE ended_at IS NOT NULL AND total_correct=1 AND total_incorrect=1 AND jlpt_questions_attempted=2")
	submission.Answers[0], submission.Answers[1] = submission.Answers[1], submission.Answers[0]
	retry, err := submit(db, Grammar, 1, submission)
	if err != nil || !reflect.DeepEqual(first, retry) {
		t.Fatalf("retry failed: %v %+v", err, retry)
	}
	submission.Answers[0] = choice(submission.Answers[0].QuestionID, (*submission.Answers[0].Answer+1)%3)
	if _, err = submit(db, Grammar, 1, submission); !errors.Is(err, errConflict) {
		t.Fatalf("changed retry: %v", err)
	}
	checkCount(t, db, 2, "SELECT sum(seen_cnt) FROM progress WHERE item_type='grammar_question'")

	reading, err := start(db, Reading, 1, config)
	if err != nil || len(reading.Questions) != 1 || reading.Questions[0].Passage == nil || *reading.Questions[0].Passage != "読む" {
		t.Fatalf("reading start: %+v %v", reading, err)
	}
	result, err := submit(db, Reading, 1, Submission{SessionID: reading.ID, Answers: []Answer{choice(417, reading.Questions[0].CorrectIndex)}})
	if err != nil || result.Score != 1 {
		t.Fatalf("reading submission: %+v %v", result, err)
	}
	checkCount(t, db, 1, "SELECT seen_cnt FROM progress WHERE item_type='reading_question' AND item_id=417")
	checkCount(t, db, 4, "SELECT seen_cnt FROM progress WHERE item_type='reading' AND item_id=417")
	checkCount(t, db, 1, "SELECT seen_cnt FROM progress WHERE item_type='grammar_question' AND item_id=417")

	sql(t, db, `INSERT INTO enhanced_study_sessions(id,user_id,session_type,notes) VALUES (200,1,'vocabulary_review','{"grammar_config":{"level":4},"seed":1234}')`)
	if _, err = submit(db, Grammar, 1, Submission{SessionID: 200}); !errors.Is(err, errLegacy) {
		t.Fatalf("legacy quiz: %v", err)
	}
	rows, total, err := history(db, Grammar, 1, 10, 0)
	if err != nil || total != 2 || len(rows) != 2 || rows[0].ID != 200 || rows[0].Config.Level != 4 || rows[1].Score == nil || *rows[1].Score != 1 || rows[1].Total != 2 {
		t.Fatalf("history: %+v %d %v", rows, total, err)
	}

	config.UseSRS = true
	config.QuestionCount = 1
	empty, err := start(db, Grammar, 1, config)
	if err != nil || empty.ID != 0 || empty.Total != 0 || empty.Questions == nil {
		t.Fatalf("expected empty review %+v, %v", empty, err)
	}
	checkCount(t, db, 3, "SELECT count(*) FROM enhanced_study_sessions")
	sql(t, db, `INSERT INTO progress(user_id,item_type,item_id,next_due) VALUES (1,'grammar_question',721,NOW()-INTERVAL '3 days');
        UPDATE progress SET next_due=NOW()-INTERVAL '1 day' WHERE item_type='grammar_question' AND item_id IN (417,932)`)
	config.QuestionType = "passage_grammar"
	due, err := questions(db, Grammar, 1, config)
	if err != nil || len(due) != 1 || due[0].ID != 932 {
		t.Fatalf("filtered due items %+v %v", due, err)
	}
	config.Level = 0
	config.QuestionType = "all"
	due, err = questions(db, Grammar, 1, config)
	if err != nil || len(due) != 1 || due[0].ID != 721 {
		t.Fatalf("all-level due items %+v %v", due, err)
	}
}
