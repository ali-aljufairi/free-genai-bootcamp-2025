package curriculum

import "strings"

// #141, #144 and #134. Match the written form and the observed first token
// from words.ndjson. Never join arbitrary alternatives or rewrite source rows.
type Reading struct{ Written, Kana, Romaji, Gloss string }

var readings = map[[2]string]Reading{
	{"真面目", "しんめんもく"}:           {"真面目", "しんめんもく", "shinmenmoku", "true character"},
	{"方々", "ほうぼう"}:              {"方々", "ほうぼう", "houbou", "here and there"},
	{"とじまり", "とじ"}:              {"戸締まり", "とじまり", "tojimari", ""},
	{"こくもつ", "こく"}:              {"穀物", "こくもつ", "kokumotsu", ""},
	{"ぶんれつ", "ぶん"}:              {"分裂", "ぶんれつ", "bunretsu", ""},
	{"じゅんかん", "じゅんか"}:           {"循環", "じゅんかん", "junkan", ""},
	{"ずぶぬれ", "ずぶ"}:              {"ずぶ濡れ", "ずぶぬれ", "zubunure", ""},
	{"ワイシャツにアイロンをかける", "わいしゃつ"}: {"ワイシャツにアイロンをかける", "わいしゃつにあいろんをかける", "waishatsu ni airon wo kakeru", ""},
}

func ReviewedReading(written, kana string) (Reading, bool) {
	first, _, _ := strings.Cut(kana, " ")
	r, ok := readings[[2]string{written, first}]
	return r, ok
}
