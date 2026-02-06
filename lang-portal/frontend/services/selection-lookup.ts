import { api } from "@/services/api";
import type { Kanji, Word } from "@/types/api";

const LOOKUP_LIMIT = 8;

export interface HighlightLookupResult {
  query: string;
  wordMatch: Word | null;
  kanjiMatch: Kanji | null;
  wordCandidates: Word[];
  kanjiCandidates: Kanji[];
}

function normalizeLookupQuery(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function lower(value: string | null | undefined): string {
  return value?.toLowerCase() ?? "";
}

function containsJapaneseScript(text: string): boolean {
  return /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/.test(text);
}

function scoreWordMatch(word: Word, query: string): number {
  const queryLower = lower(query);
  const kanji = lower((word as { kanji?: string }).kanji);
  const kana = lower((word as { kana?: string }).kana);
  const romaji = lower(word.romaji);
  const english = lower(word.english);

  let score = 0;

  if (kanji && kanji === queryLower) score += 120;
  if (kana && kana === queryLower) score += 110;
  if (romaji && romaji === queryLower) score += 95;
  if (english && english === queryLower) score += 90;

  if (kanji && kanji.startsWith(queryLower)) score += 80;
  if (kana && kana.startsWith(queryLower)) score += 70;
  if (romaji && romaji.startsWith(queryLower)) score += 45;
  if (english && english.startsWith(queryLower)) score += 35;

  if (kanji && kanji.includes(queryLower)) score += 40;
  if (kana && kana.includes(queryLower)) score += 35;
  if (romaji && romaji.includes(queryLower)) score += 18;
  if (english && english.includes(queryLower)) score += 16;

  return score;
}

function scoreKanjiMatch(kanji: Kanji, query: string): number {
  const queryLower = lower(query);
  const character = lower(kanji.character);
  const heisig = lower((kanji as { heisig_en?: string }).heisig_en);
  const detail = lower((kanji as { detail?: string }).detail);
  const onyomi = lower(kanji.onyomi);
  const kunyomi = lower(kanji.kunyomi);
  const meanings = Array.isArray(kanji.meanings)
    ? kanji.meanings.map((item) => lower(item))
    : [];

  let score = 0;

  if (character && character === queryLower) score += 130;
  if (meanings.some((item) => item === queryLower)) score += 90;
  if (heisig && heisig === queryLower) score += 75;

  if (meanings.some((item) => item.startsWith(queryLower))) score += 55;
  if (heisig && heisig.startsWith(queryLower)) score += 35;
  if (onyomi && onyomi.includes(queryLower)) score += 30;
  if (kunyomi && kunyomi.includes(queryLower)) score += 30;

  if (meanings.some((item) => item.includes(queryLower))) score += 25;
  if (detail && detail.includes(queryLower)) score += 16;

  return score;
}

function rankWords(items: Word[], query: string): Word[] {
  return [...items]
    .map((item) => ({ item, score: scoreWordMatch(item, query) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

function rankKanji(items: Kanji[], query: string): Kanji[] {
  return [...items]
    .map((item) => ({ item, score: scoreKanjiMatch(item, query) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

export async function lookupHighlightedText(rawQuery: string): Promise<HighlightLookupResult> {
  const query = normalizeLookupQuery(rawQuery);
  if (!query) {
    throw new Error("No selected text provided");
  }

  const shouldQueryKanji = containsJapaneseScript(query);

  const [wordResponse, kanjiResponse] = await Promise.all([
    api.word.search({
      q: query,
      limit: LOOKUP_LIMIT,
      offset: 0,
    }),
    shouldQueryKanji
      ? api.kanji.search({
          q: query,
          page: 1,
          pageSize: LOOKUP_LIMIT,
        })
      : Promise.resolve({
          items: [],
          total: 0,
          page: 1,
          pageSize: LOOKUP_LIMIT,
          totalPages: 0,
        }),
  ]);

  const rankedWords = rankWords((wordResponse.items as Word[]) ?? [], query).slice(0, 3);
  const rankedKanji = rankKanji((kanjiResponse.items as Kanji[]) ?? [], query).slice(0, 3);

  const wordMatch = rankedWords[0] ?? null;
  const kanjiMatch = rankedKanji[0] ?? null;

  return {
    query,
    wordMatch,
    kanjiMatch,
    wordCandidates: rankedWords,
    kanjiCandidates: rankedKanji,
  };
}
