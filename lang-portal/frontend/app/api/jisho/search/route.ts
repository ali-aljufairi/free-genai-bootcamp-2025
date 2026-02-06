import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse } from "@/lib/api-utils";

const JISHO_ENDPOINT = "https://jisho.org/api/v1/search/words";
const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 20;
const MAX_QUERY_LENGTH = 64;
const REQUEST_TIMEOUT_MS = 7000;

interface DictionaryEntry {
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

type UnknownRecord = Record<string, unknown>;

function getString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function getStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const output: string[] = [];
  for (const item of value) {
    const next = getString(item);
    if (next) {
      output.push(next);
    }
  }
  return output;
}

function parseDictionaryEntries(payload: unknown, limit: number): DictionaryEntry[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const data = Array.isArray((payload as UnknownRecord).data)
    ? ((payload as UnknownRecord).data as unknown[])
    : [];

  const entries: DictionaryEntry[] = [];

  for (let index = 0; index < data.length && entries.length < limit; index += 1) {
    const row = data[index];
    if (!row || typeof row !== "object") {
      continue;
    }

    const record = row as UnknownRecord;
    const slug = getString(record.slug);
    if (!slug) {
      continue;
    }

    const japaneseItems = Array.isArray(record.japanese) ? record.japanese : [];
    const primaryJapanese =
      japaneseItems.length > 0 && japaneseItems[0] && typeof japaneseItems[0] === "object"
        ? (japaneseItems[0] as UnknownRecord)
        : {};

    const word = getString(primaryJapanese.word);
    const reading = getString(primaryJapanese.reading);

    const senses = Array.isArray(record.senses) ? record.senses : [];
    const primarySense =
      senses.length > 0 && senses[0] && typeof senses[0] === "object"
        ? (senses[0] as UnknownRecord)
        : {};

    const meanings = getStringArray(primarySense.english_definitions);
    const partsOfSpeech = getStringArray(primarySense.parts_of_speech);
    const tags = getStringArray(primarySense.tags);
    const jlpt = getStringArray(record.jlpt);

    entries.push({
      id: `${slug}-${index}`,
      slug,
      word,
      reading,
      meanings,
      partsOfSpeech,
      jlpt,
      tags,
      isCommon: Boolean(record.is_common),
      url: `https://jisho.org/search/${encodeURIComponent(word || slug)}`,
    });
  }

  return entries;
}

export async function GET(request: NextRequest): Promise<Response> {
  const queryParam = request.nextUrl.searchParams.get("q");
  const limitParam = request.nextUrl.searchParams.get("limit");
  const query = queryParam?.trim() ?? "";

  if (!query) {
    return createErrorResponse("Query parameter 'q' is required", "INVALID_QUERY", 400);
  }

  if (query.length > MAX_QUERY_LENGTH) {
    return createErrorResponse(
      `Query is too long (max ${MAX_QUERY_LENGTH} characters)`,
      "QUERY_TOO_LONG",
      400
    );
  }

  let limit = DEFAULT_LIMIT;
  if (limitParam) {
    const parsedLimit = Number.parseInt(limitParam, 10);
    if (!Number.isNaN(parsedLimit)) {
      limit = Math.min(Math.max(parsedLimit, 1), MAX_LIMIT);
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const upstream = await fetch(
      `${JISHO_ENDPOINT}?keyword=${encodeURIComponent(query)}`,
      {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
        signal: controller.signal,
      }
    );

    if (!upstream.ok) {
      return createErrorResponse(
        `Dictionary lookup failed with status ${upstream.status}`,
        "DICTIONARY_UPSTREAM_ERROR",
        502
      );
    }

    const payload = await upstream.json();
    const entries = parseDictionaryEntries(payload, limit);

    return createSuccessResponse({
      query,
      entries,
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error && (error.name === "AbortError" || error.message.includes("aborted"));

    if (isTimeout) {
      return createErrorResponse("Dictionary request timed out", "DICTIONARY_TIMEOUT", 504);
    }

    return createErrorResponse("Dictionary lookup failed", "DICTIONARY_REQUEST_FAILED", 502);
  } finally {
    clearTimeout(timeout);
  }
}

