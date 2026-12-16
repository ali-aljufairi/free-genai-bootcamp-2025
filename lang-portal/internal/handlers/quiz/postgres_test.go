//go:build quiz_postgres

package quiz

import (
	"crypto/rand"
	"errors"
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
	sql(t, db, "CREATE TABLE units(id int PRIMARY KEY); CREATE TABLE kanji(id int PRIMARY KEY); CREATE TABLE words(id int PRIMARY KEY, kanji text, kana text, english text);")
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

func TestReviewedPostgres(t *testing.T) {
	db := postgresFixture(t)
	sql(t, db, `
 UPDATE jlpt_questions SET original_id=6945 WHERE id=11;
 UPDATE jlpt_grammar_questions SET question_text='どれも同じ品質だというなら ＿ にこしたことはない。',answers='["価格","安全性","大きさ","安い"]',correct_answer_index=1 WHERE id=417;
 UPDATE jlpt_questions SET original_id=16397 WHERE id=14;
 UPDATE jlpt_reading_questions SET question_text='「①植物のかおりを楽しんできました」とあるが、その楽しみかたはどれか。' WHERE id=417;
 INSERT INTO jlpt_questions(id,original_id,title,level,tag,kind,raw_data) VALUES (15,16364,'Notice',5,'read','short_passage','{}');
 INSERT INTO jlpt_reading_questions(id,question_id,question_type,question_text,passage,answers,correct_answer_index) VALUES (418,15,'short_passage','このメールからわかることは何か。','お知らせ','["一","二"]',1);
 `)
	cfg := Config{Level: 5, QuestionType: "all", QuestionCount: 10, ShuffleOptions: true}
	picks, err := questions(db, Grammar, 1, cfg)
	if err != nil || len(picks) != 2 {
		t.Fatal(err, picks)
	}
	for _, q := range picks {
		if q.ID == 417 && q.Answers[q.CorrectIndex] != "安い" {
			t.Fatal(q)
		}
	}
	picks, err = questions(db, Reading, 1, cfg)
	if err != nil || len(picks) != 0 {
		t.Fatal(err, picks)
	}
	sql(t, db, `UPDATE jlpt_reading_questions SET question_text='別の質問' WHERE id=417`)
	picks, err = questions(db, Reading, 1, cfg)
	if err != nil || len(picks) != 1 || picks[0].ID != 417 {
		t.Fatal(err, picks)
	}
}
