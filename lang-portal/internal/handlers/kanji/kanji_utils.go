package kanji

func convertModelToKanji(k KanjiModel) Kanji {
	meanings := make([]string, 0)
	if len(k.Meanings) > 0 {
		meanings = []string(k.Meanings)
	}

	return Kanji{
		ID:          k.ID,
		GroupIDs:    k.GroupIDs,
		Character:   k.Character,
		HeisigEn:    k.HeisigEn,
		Meanings:    meanings,
		Detail:      k.Detail,
		Unicode:     k.Unicode,
		Onyomi:      k.Onyomi,
		Kunyomi:     k.Kunyomi,
		JLPT:        k.JLPT,
		Frequency:   k.Frequency,
		Components:  k.Components,
		StrokeCount: k.StrokeCount,
		StrokesSVG:  k.StrokesSVG,
		AudioPath:   k.AudioPath,
	}
}

func convertModelsToKanji(kanji []KanjiModel) []Kanji {
	result := make([]Kanji, len(kanji))
	for i, k := range kanji {
		result[i] = convertModelToKanji(k)
	}
	return result
}

func buildSearchParams(query string, jlpt *int, strokesMin *int, strokesMax *int, hasSVG *bool,
	frequencyMin *int, frequencyMax *int, onyomi *bool, kunyomi *bool, components *string,
	groupIDs []int64, limit *int, offset *int) KanjiSearchParams {

	params := KanjiSearchParams{}

	if query != "" {
		params.Query = &query
	}
	if jlpt != nil {
		params.JLPT = jlpt
	}
	if strokesMin != nil {
		params.StrokesMin = strokesMin
	}
	if strokesMax != nil {
		params.StrokesMax = strokesMax
	}
	if hasSVG != nil {
		params.HasSVG = hasSVG
	}
	if frequencyMin != nil {
		params.FrequencyMin = frequencyMin
	}
	if frequencyMax != nil {
		params.FrequencyMax = frequencyMax
	}
	if onyomi != nil {
		params.Onyomi = onyomi
	}
	if kunyomi != nil {
		params.Kunyomi = kunyomi
	}
	if components != nil && *components != "" {
		params.Components = components
	}
	if len(groupIDs) > 0 {
		params.GroupID = groupIDs
	}
	if limit != nil {
		params.Limit = limit
	}
	if offset != nil {
		params.Offset = offset
	}

	return params
}

func calculateTotalPages(total int64, pageSize int) int64 {
	if pageSize <= 0 {
		return 0
	}
	return (total + int64(pageSize) - 1) / int64(pageSize)
}
