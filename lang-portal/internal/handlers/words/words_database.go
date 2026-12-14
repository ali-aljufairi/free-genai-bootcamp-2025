package words

import (
	"lang-portal/internal/repositories"
)

func (h *WordsHandler) getWordsFromStore(userID int64, page, pageSize int) ([]Word, int64, error) {
	words, total, err := h.Store.List(userID, page, pageSize)
	if err != nil {
		return nil, 0, err
	}

	converted := convertModelsToWords(words)
	return converted, total, nil
}

func (h *WordsHandler) searchWordsFromStore(params repositories.SearchWordsParams) ([]Word, int64, error) {
	words, total, err := h.Store.Search(params)
	if err != nil {
		return nil, 0, err
	}

	converted := convertModelsToWords(words)
	return converted, total, nil
}

func calculateTotalPages(total int64, pageSize int) int64 {
	if pageSize <= 0 {
		return 0
	}
	return (total + int64(pageSize) - 1) / int64(pageSize)
}
