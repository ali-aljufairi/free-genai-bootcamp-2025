"use client"

import type { Word } from "@/types/api"
import type { PartOfSpeech } from "@/types/pos-enum"
import { useWords } from "./useWord"
import { type LibraryKanji, useKanji } from "./useKanji"

export type ContentType = "words" | "kanji" | "both"

export interface VocabularyBrowserFilters {
  search?: string
  contentType: ContentType
  hasKanji?: boolean
  partOfSpeech?: PartOfSpeech[]
  jlpt?: number
  correctCountMin?: 0 | 1
  onyomi?: boolean
  kunyomi?: boolean
  sortBy?: "frequency"
  selectedGroups?: number[]
  page: number
}

export type UnifiedItem = { kind: "word"; item: Word } | { kind: "kanji"; item: LibraryKanji }

export function entryTerm(entry: UnifiedItem) {
  if (entry.kind === "kanji") return entry.item.character
  return entry.item.kanji || entry.item.japanese || entry.item.kana || entry.item.romaji
}

export function useVocabularyBrowser(filters: VocabularyBrowserFilters, enabled = true) {
  const shared = {
    page: filters.page,
    q: filters.search?.trim() || undefined,
    jlpt: filters.jlpt,
    group_id: filters.selectedGroups?.join(",") || undefined,
  }
  const showWords = filters.contentType !== "kanji"
  const showKanji = filters.contentType !== "words"
  const words = useWords(
    {
      ...shared,
      has_kanji: filters.hasKanji,
      part_of_speech: filters.partOfSpeech?.join(",") || undefined,
      correct_count: filters.correctCountMin,
    },
    enabled && showWords,
  )
  const kanji = useKanji(
    {
      ...shared,
      onyomi: filters.onyomi,
      kunyomi: filters.kunyomi,
      sort_by: filters.sortBy,
    },
    enabled && showKanji,
  )

  const wordPage = showWords ? words.data : undefined
  const kanjiPage = showKanji ? kanji.data : undefined
  const items: UnifiedItem[] = [
    ...(wordPage?.items ?? []).map((item) => ({ kind: "word" as const, item })),
    ...(kanjiPage?.items ?? []).map((item) => ({ kind: "kanji" as const, item })),
  ]
  const active = !showWords ? [kanji] : !showKanji ? [words] : [words, kanji]

  return {
    items,
    total: (wordPage?.total ?? 0) + (kanjiPage?.total ?? 0),
    totalPages: Math.max(wordPage?.totalPages ?? 0, kanjiPage?.totalPages ?? 0),
    isLoading: enabled && active.some((query) => query.isLoading),
    isError: active.some((query) => query.isError || query.isPaused),
    retry: () =>
      active.forEach((query) => {
        void query.refetch()
      }),
  }
}
