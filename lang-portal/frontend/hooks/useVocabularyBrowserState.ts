"use client"

import { isValidPartOfSpeech } from "@/types/pos-enum"
import { changeFilters, positiveInteger, useLibraryPage } from "@/components/vocabulary/library-navigation"
import type { ContentType, VocabularyBrowserFilters } from "./api/useVocabularyBrowser"

const wordParams = { pos: null, script: null, correct: null }
const kanjiParams = { on: null, kun: null, sort: null }
const filterParams = { ...wordParams, ...kanjiParams, group: null, jlpt: null }

export function useVocabularyBrowserState() {
  const { params, page } = useLibraryPage()
  const rawGroups = params.getAll("group").flatMap((group) => group.split(","))
  const ids = rawGroups.map(positiveInteger)
  const invalidGroup = ids.some((id) => id === undefined)
  const selectedGroups = [...new Set(ids.filter((id): id is number => !!id))].sort((a, b) => a - b)
  const type = params.get("type")
  const contentType =
    type === "kanji" || type === "both" || type === "words" ? type : selectedGroups.length ? "both" : "words"
  const jlpt = positiveInteger(params.get("jlpt"))
  const correct = params.get("correct")
  const words = contentType !== "kanji"
  const kanji = contentType !== "words"
  const filters: VocabularyBrowserFilters = {
    page,
    search: params.get("q") ?? "",
    contentType,
    jlpt: jlpt && jlpt <= 5 ? jlpt : undefined,
    hasKanji: words && params.get("script") === "kanji" ? true : undefined,
    partOfSpeech: words ? [...new Set(params.get("pos")?.split(",").filter(isValidPartOfSpeech))].sort() : [],
    correctCountMin: words && (correct === "0" || correct === "1") ? (Number(correct) as 0 | 1) : undefined,
    onyomi: kanji && params.get("on") === "1" ? true : undefined,
    kunyomi: kanji && params.get("kun") === "1" ? true : undefined,
    sortBy: kanji && params.get("sort") === "frequency" ? "frequency" : undefined,
    selectedGroups,
  }

  function setType(type: ContentType) {
    changeFilters({
      type,
      ...(type === "words" ? kanjiParams : {}),
      ...(type === "kanji" ? wordParams : {}),
    })
  }

  function setGroups(groups: number[]) {
    changeFilters({ group: groups.join(","), type: contentType })
  }

  function clearFilters() {
    changeFilters({ ...filterParams, ...(contentType === "both" ? { type: "both" } : {}) })
  }

  function browseAllWords() {
    changeFilters({ ...filterParams, type: null, q: null, addTo: null })
  }

  return {
    filters,
    target: params.get("addTo"),
    invalidGroup,
    selectedGroups,
    setType,
    setGroups,
    clearFilters,
    browseAllWords,
  }
}
