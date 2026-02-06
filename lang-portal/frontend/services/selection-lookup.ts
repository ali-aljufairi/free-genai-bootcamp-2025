const MAX_RESULTS = 8;

export interface DictionaryEntry {
  id: string;
  slug: string;
  word: string | null;
  reading: string | null;
  meanings: string[];
  partsOfSpeech: string[];
  jlpt: string[];
  tags: string[];
  isCommon: boolean;
  url: string;
}

export interface HighlightLookupResult {
  query: string;
  bestMatch: DictionaryEntry | null;
  alternatives: DictionaryEntry[];
}

interface LookupApiResponse {
  success: boolean;
  data?: {
    query: string;
    entries: DictionaryEntry[];
  };
  error?: {
    error?: string;
  };
}

function normalizeLookupQuery(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function lower(value: string | null | undefined): string {
  return value?.toLowerCase() ?? "";
}

function scoreEntry(entry: DictionaryEntry, query: string): number {
  const queryLower = lower(query);
  let score = 0;

  const word = lower(entry.word);
  const reading = lower(entry.reading);
  const slug = lower(entry.slug);

  if (word && word === queryLower) score += 140;
  if (reading && reading === queryLower) score += 130;
  if (slug && slug === queryLower) score += 120;
  if (entry.meanings.some((meaning) => lower(meaning) === queryLower)) score += 90;

  if (word && word.startsWith(queryLower)) score += 75;
  if (reading && reading.startsWith(queryLower)) score += 70;
  if (slug && slug.startsWith(queryLower)) score += 65;
  if (entry.meanings.some((meaning) => lower(meaning).startsWith(queryLower))) score += 42;

  if (word && word.includes(queryLower)) score += 36;
  if (reading && reading.includes(queryLower)) score += 32;
  if (slug && slug.includes(queryLower)) score += 30;
  if (entry.meanings.some((meaning) => lower(meaning).includes(queryLower))) score += 20;

  if (entry.isCommon) score += 4;
  if (entry.jlpt.length > 0) score += 2;

  return score;
}

function rankEntries(entries: DictionaryEntry[], query: string): DictionaryEntry[] {
  return [...entries]
    .map((entry) => ({ entry, score: scoreEntry(entry, query) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.entry);
}

export async function lookupHighlightedText(rawQuery: string): Promise<HighlightLookupResult> {
  const query = normalizeLookupQuery(rawQuery);
  if (!query) {
    throw new Error("No selected text provided");
  }

  const response = await fetch(
    `/api/jisho/search?q=${encodeURIComponent(query)}&limit=${MAX_RESULTS}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );

  const payload = (await response.json()) as LookupApiResponse;
  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error?.error || "Failed to fetch dictionary results");
  }

  const ranked = rankEntries(payload.data.entries, query).slice(0, MAX_RESULTS);

  return {
    query,
    bestMatch: ranked[0] ?? null,
    alternatives: ranked.slice(1),
  };
}
