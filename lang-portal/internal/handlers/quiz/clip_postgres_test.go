//go:build quiz_postgres

package quiz

import (
	"errors"
	"slices"
	"testing"

	"gorm.io/gorm"
)

func TestPostgresClipQuiz(t *testing.T) {
	db := postgresFixture(t)
	applyMigration(t, db, "00045_media_clips")
	applyMigration(t, db, "00046_clip_transcription")
	applyMigration(t, db, "00055_review_clip_transcripts")
	sql(t, db, `
        INSERT INTO media_links(user_id,name,token_hash) VALUES (1,'Home',sha256('one')),(2,'Theirs',sha256('two'));
        INSERT INTO media_clips(user_id,link_id,source,external_id,source_item_id,series_title,item_title,season_number,episode_number,start_ms,end_ms,japanese_text,english_text,media_url)
        VALUES (1,1,'jellyfin','aaaaaaaaaaaaaaa1','item1','Detective Conan','Kid vs. Hakuba',34,8,1000,3500,'真実はいつもひとつ！','There is only one truth!','https://clips.example.test/1.mp4'),
               (1,1,'jellyfin','aaaaaaaaaaaaaaa2','item1','Detective Conan','Kid vs. Hakuba',34,8,5000,7000,'怪盗キッドが現れた。','Kaito Kid has appeared.','https://clips.example.test/2.mp4'),
               (1,1,'jellyfin','aaaaaaaaaaaaaaa3','item1','Detective Conan','Kid vs. Hakuba',34,8,9000,11000,'警察を呼んでください。',NULL,'https://clips.example.test/3.mp4'),
               (1,1,'jellyfin','aaaaaaaaaaaaaaa4','item2','Frieren','Episode 1',1,1,0,2000,'魔法はイメージの世界だ。','Magic is a world of imagination.','https://clips.example.test/4.mp4'),
               (1,1,'jellyfin','aaaaaaaaaaaaaaa5','item2','Frieren','Episode 1',1,1,3000,5000,'エルフの寿命は長い。','Elves live a long time.','https://clips.example.test/5.mp4'),
               (2,2,'jellyfin','bbbbbbbbbbbbbbb1','item9','Private Show','Episode 9',1,9,0,2000,'他の人のセリフです。','Someone else''s line.','https://clips.example.test/9.mp4');
    `)
	sql(t, db, `INSERT INTO media_clips(user_id,link_id,source,external_id,source_item_id,series_title,item_title,start_ms,end_ms,japanese_text,english_text,transcribed,media_url)
		VALUES (1,1,'jellyfin','aaaaaaaaaaaaaaa6','item3','Unchecked','Episode 2',1000,3000,'未確認です。','Unverified.',true,'https://clips.example.test/6.mp4')`)
	var others []int64
	if err := db.Raw("SELECT id FROM media_clips WHERE user_id = 2").Scan(&others).Error; err != nil || len(others) != 1 {
		t.Fatal(err)
	}

	issued, err := start(db, Clips, 1, Config{QuestionType: "all", QuestionCount: 10})
	if err != nil {
		t.Fatal(err)
	}
	if issued.ID <= 0 || len(issued.Questions) != 5 {
		t.Fatalf("invalid clip set %+v", issued)
	}
	submission := Submission{SessionID: issued.ID}
	for _, q := range issued.Questions {
		if q.ID == others[0] || q.Clip == nil || q.Clip.ID != q.ID || q.Clip.URL != "" || slices.Contains(q.Answers, "他の人のセリフです。") || slices.Contains(q.Answers, "未確認です。") || slices.Contains(q.Answers, "Unverified.") {
			t.Fatalf("clip set leaked another learner's clip or lost its media: %+v", q)
		}
		submission.Answers = append(submission.Answers, choice(q.ID, q.CorrectIndex))
	}
	checkCount(t, db, 1, "SELECT count(*) FROM enhanced_study_sessions WHERE session_type = 'mixed' AND notes -> 'clip_config' IS NOT NULL")

	if _, err = submit(db, Clips, 2, submission); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("another learner: %v", err)
	}
	if _, err = submit(db, Grammar, 1, submission); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("wrong kind: %v", err)
	}
	result, err := submit(db, Clips, 1, submission)
	if err != nil || result.Score != 5 {
		t.Fatalf("clip submission: %+v %v", result, err)
	}
	checkCount(t, db, 5, "SELECT count(*) FROM progress WHERE user_id = 1 AND item_type = 'clip_question' AND correct_cnt = 1")
	retry, err := submit(db, Clips, 1, submission)
	if err != nil || retry.Score != 5 {
		t.Fatalf("retry: %+v %v", retry, err)
	}
	checkCount(t, db, 5, "SELECT sum(seen_cnt) FROM progress WHERE item_type = 'clip_question'")

	frieren, err := questions(db, Clips, 1, Config{QuestionType: "meaning", QuestionCount: 10, Series: "Frieren", RequiredCorrectCount: ptr(5)})
	if err != nil || len(frieren) != 2 {
		t.Fatalf("series filter: %+v %v", frieren, err)
	}
	for _, q := range frieren {
		if q.Clip.Series != "Frieren" || q.QuestionType != ClipMeaning {
			t.Fatalf("unexpected series question %+v", q)
		}
	}

	due, err := questions(db, Clips, 1, Config{QuestionType: "all", QuestionCount: 10, UseSRS: true})
	if err != nil || len(due) != 0 {
		t.Fatalf("nothing should be due yet: %+v %v", due, err)
	}
	sql(t, db, "UPDATE progress SET next_due = NOW() - INTERVAL '1 hour' WHERE item_type = 'clip_question' AND item_id = (SELECT min(id) FROM media_clips)")
	due, err = questions(db, Clips, 1, Config{QuestionType: "all", QuestionCount: 10, UseSRS: true})
	if err != nil || len(due) != 1 {
		t.Fatalf("one clip should be due: %+v %v", due, err)
	}

	rows, total, err := history(db, Clips, 1, 10, 0)
	if err != nil || total != 1 || len(rows) != 1 || rows[0].Score == nil || *rows[0].Score != 5 {
		t.Fatalf("clip history: %+v %d %v", rows, total, err)
	}
	if _, total, err = history(db, Grammar, 1, 10, 0); err != nil || total != 0 {
		t.Fatalf("clip sets must not show in grammar history: %d %v", total, err)
	}

	sql(t, db, "UPDATE media_clips SET transcribed = TRUE WHERE id = (SELECT min(id) FROM media_clips)")
	if due, err = questions(db, Clips, 1, Config{QuestionType: ClipListening, QuestionCount: 10, UseSRS: true}); err != nil || len(due) != 0 {
		t.Fatalf("unreviewed clip was due: %+v %v", due, err)
	}
	sql(t, db, "UPDATE media_clips SET reviewed_japanese = '学校に行く。', reviewed_english = 'Go to school.' WHERE id = (SELECT min(id) FROM media_clips)")
	if due, err = questions(db, Clips, 1, Config{QuestionType: ClipMeaning, QuestionCount: 10, UseSRS: true}); err != nil || len(due) != 1 || due[0].QuestionText != "学校に行く。" || due[0].Answers[due[0].CorrectIndex] != "Go to school." {
		t.Fatalf("corrected line missing: %+v %v", due, err)
	}

	// A saved YouTube moment is quizzed like any clip and plays between its saved times.
	sql(t, db, `INSERT INTO media_clips(user_id,source,external_id,source_item_id,series_title,item_title,start_ms,end_ms,japanese_text,media_url)
        VALUES (1,'youtube','cccccccccccccccc1','dQw4w9WgXcQ','YouTube','From 1:01',61000,63500,'行ってきます。','https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')`)
	moments, err := questions(db, Clips, 1, Config{QuestionType: "listening", QuestionCount: 10, Series: "YouTube", RequiredCorrectCount: ptr(5)})
	if err != nil || len(moments) != 1 {
		t.Fatalf("youtube moment: %+v %v", moments, err)
	}
	if m := moments[0].Clip; m.Kind != ClipYouTube || m.StartMS != 61000 || m.EndMS != 63500 {
		t.Fatalf("youtube media %+v", m)
	}
}

func TestPostgresClipVocabularyUsesOnlyThisLearnersProgress(t *testing.T) {
	db := postgresFixture(t)
	applyMigration(t, db, "00045_media_clips")
	applyMigration(t, db, "00046_clip_transcription")
	applyMigration(t, db, "00055_review_clip_transcripts")
	sql(t, db, `
        INSERT INTO words(id,kanji,kana,english) VALUES
            (101,'学校','がっこう','school'),(102,'世界','せかい','world'),
            (103,'電車','でんしゃ','train'),(104,'時間','じかん','time'),
            (105,'天気','てんき','weather'),(106,'学校','がっこう','school');
        INSERT INTO progress(user_id,item_type,item_id,seen_cnt,correct_cnt) VALUES
            (1,'word',106,1,1),(1,'word',102,1,0),(2,'word',102,1,1);
        INSERT INTO media_links(user_id,name,token_hash) VALUES (1,'Home',sha256('one')),(2,'Other',sha256('two'));
        INSERT INTO media_clips(user_id,link_id,source,external_id,source_item_id,series_title,item_title,start_ms,end_ms,japanese_text,transcribed,media_url)
        VALUES (1,1,'jellyfin','aaaaaaaaaaaaaaa1','item1','One','First',100,3500,'学校へ行こう',true,'https://clips.example.test/1.mp4'),
               (1,1,'jellyfin','aaaaaaaaaaaaaaa2','item2','Two','Second',100,3000,'世界は広い',true,'https://clips.example.test/2.mp4'),
               (2,2,'jellyfin','bbbbbbbbbbbbbbb1','item3','Other','Third',100,3500,'世界は広い',true,'https://clips.example.test/3.mp4');
    `)
	set := Config{QuestionType: ClipFamiliar, QuestionCount: 10}
	if qs, err := questions(db, Clips, 1, set); err != nil || len(qs) != 0 {
		t.Fatalf("unreviewed speech in vocabulary: %+v %v", qs, err)
	}
	sql(t, db, "UPDATE media_clips SET reviewed_japanese = japanese_text")
	a, err := start(db, Clips, 1, set)
	if err != nil || len(a.Questions) != 1 || a.Questions[0].Clip.Series != "One" {
		t.Fatalf("learner 1: %+v %v", a, err)
	}
	checkChoice(t, a.Questions[0], "学校")
	b, err := questions(db, Clips, 2, set)
	if err != nil || len(b) != 1 || b[0].Clip.Series != "Other" {
		t.Fatalf("learner 2: %+v %v", b, err)
	}
	checkChoice(t, b[0], "世界")
	set.Series = "Two"
	if qs, err := questions(db, Clips, 1, set); err != nil || len(qs) != 0 {
		t.Fatalf("incorrect or another learner's answer treated as known: %v, %v", qs, err)
	}
	for kind, answer := range map[string]string{ClipReading: "せかい", ClipWordMeaning: "world"} {
		set.QuestionType = kind
		qs, err := questions(db, Clips, 1, set)
		if err != nil || len(qs) != 1 || qs[0].QuestionType != kind {
			t.Fatalf("expected %s: %v, %v", kind, qs, err)
		}
		checkChoice(t, qs[0], answer)
	}
	set.UseSRS = true
	if qs, err := questions(db, Clips, 1, set); err != nil || len(qs) != 0 {
		t.Fatal("ignored due filter")
	}
	sub := Submission{SessionID: a.ID, Answers: []Answer{choice(a.Questions[0].ID, a.Questions[0].CorrectIndex)}}
	sql(t, db, "UPDATE words SET english='changed' WHERE kanji='学校'")
	if _, err := submit(db, Clips, 2, sub); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatal("foreign submission")
	}
	for range 2 {
		r, err := submit(db, Clips, 1, sub)
		if err != nil || r.Score != 1 {
			t.Fatalf("bad replay %v %v", r, err)
		}
	}
	checkCount(t, db, 1, "SELECT sum(seen_cnt) FROM progress WHERE user_id=1 AND item_type='clip_question'")
	checkCount(t, db, 2, "SELECT seen_cnt FROM progress WHERE user_id=1 AND item_type='word' AND item_id=106")
	checkCount(t, db, 1, "SELECT sum(seen_cnt) FROM progress WHERE user_id=2 AND item_type='word'")
	set.UseSRS = false
	set.QuestionType = ClipWordMeaning
	miss, err := start(db, Clips, 1, set)
	if err != nil || len(miss.Questions) != 1 {
		t.Fatalf("missing word set: %v", err)
	}
	q := miss.Questions[0]
	for range 2 {
		if _, err := submit(db, Clips, 1, Submission{SessionID: miss.ID, Answers: []Answer{choice(q.ID, (q.CorrectIndex+1)%len(q.Answers))}}); err != nil {
			t.Fatal(err)
		}
	}
	checkCount(t, db, 2, "SELECT seen_cnt FROM progress WHERE user_id=1 AND item_type='word' AND item_id=102 AND correct_cnt=0")
	checkCount(t, db, 1, "SELECT seen_cnt FROM progress WHERE user_id=2 AND item_type='word' AND item_id=102 AND correct_cnt=1")
}
