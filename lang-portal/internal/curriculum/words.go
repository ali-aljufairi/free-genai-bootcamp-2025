package curriculum

const (
	student = "item.jlpt = 5 AND item.kanji = '学生' AND item.kana = 'がくしょう' AND item.english = 'student'"
	gate    = "item.jlpt = 5 AND item.kanji = '門' AND item.kana = 'もん' AND item.english LIKE 'branch of learning%, gate'"

	Kana         = "CASE WHEN " + student + " THEN 'がくせい' ELSE item.kana END"
	KanaPrompt   = "CASE WHEN " + gate + " THEN '「もん」が あいています。' ELSE " + Kana + " END"
	Romaji       = "CASE WHEN " + student + " THEN 'gakusei' ELSE item.romaji END"
	English      = "CASE WHEN " + gate + " THEN 'gate' ELSE item.english END"
	PartOfSpeech = "CASE WHEN " + gate + " THEN 'noun' ELSE CAST(item.part_of_speech AS TEXT) END"
	AudioPath    = "CASE WHEN " + student + " OR " + gate + " THEN NULL ELSE item.audio_path END"
)
