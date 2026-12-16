import "server-only"
import { z } from "zod"
import { serviceUrl } from "./service-url"

function studyTool(name: string, description: string, query?: string) {
  return {
    type: "function" as const,
    name,
    description,
    strict: true,
    parameters: {
      type: "object",
      properties: query ? { query: { type: "string", description: query } } : {},
      required: query ? ["query"] : [],
      additionalProperties: false,
    },
  }
}

export const studyTools = [
  studyTool(
    "study_progress",
    "Check teaching preferences, JLPT level (5 is beginner), daily review goal, reviews completed today, due items by subject, words studied, streak, active days, recent finished activities and scores. Use this before personalizing a study plan. Recent lists are samples, newest first. Active days use the study calendar and do not count reviews. Null means unavailable.",
  ),
  studyTool(
    "lookup_saved_word",
    "Search all of the learner's personal groups. Returns up to five matches, exact first. Only exact_match=true confirms that the specific term is saved. Other entries are substring matches. If partial is true, more matches exist.",
    "A Japanese word, reading or English meaning the learner asks about.",
  ),
  studyTool(
    "lookup_word",
    "Find up to five dictionary matches for a Japanese word, reading or English meaning.",
    "One word or short phrase, preferably the dictionary form.",
  ),
  studyTool(
    "lookup_grammar",
    "Search the learner's accessible grammar library for a pattern and its usage.",
    "A short Japanese grammar form such as ながら.",
  ),
  studyTool("recent_grammar", "Find recently studied grammar patterns for review or follow-up practice."),
]

export const studyToolLabels: Record<string, string> = {
  study_progress: "Checking your progress",
  lookup_saved_word: "Checking your saved words",
  lookup_word: "Looking in the dictionary",
  lookup_grammar: "Checking the grammar library",
  recent_grammar: "Checking your recent grammar",
}

const noArgs = z.strictObject({})
const searchArgs = z.strictObject({
  query: z
    .string()
    .trim()
    .normalize("NFKC")
    .min(1)
    .max(64)
    .regex(/^[\p{L}\p{M}\p{N} 〜~・+()’'.,-]+$/u)
    .regex(/\p{L}/u),
})
const count = z.int().nonnegative()
const level = z.int().min(1).max(5)
const settings = z.object({
  current_jlpt_level: level,
  daily_review_target: z.int().min(1).max(100),
  hide_english: z.boolean().nullable().catch(null),
  ui_language: z.enum(["ja", "en"]).nullable().catch(null),
})
const stats = z
  .object({
    items_in_review: count,
    reviews_completed_today: count.optional(),
    daily_review_progress: count.optional(),
    review_counts: z.object({
      vocabulary: count,
      kanji: count,
      grammar: count,
      reading: count,
      clips: count.optional(),
    }),
    study_streak_days: count,
    total_sessions_completed: count,
    total_study_sessions: count,
  })
  .refine(
    (data) =>
      data.total_sessions_completed <= data.total_study_sessions &&
      data.items_in_review === Object.values(data.review_counts).reduce((sum, size) => sum + size, 0),
  )
const vocabulary = z
  .object({
    total_words_studied: count,
    total_available_words: count,
  })
  .refine((data) => data.total_words_studied <= data.total_available_words)
const calendar = z
  .object({ dates: z.array(z.iso.date()), today: z.iso.date().optional() })
  .transform(({ dates, today }) => {
    const day = 86_400_000
    const dayNumber = Math.floor((today ? Date.parse(today) : Date.now()) / day)
    const ages = Array.from(new Set(dates), (date) => dayNumber - Date.parse(date) / day).filter(
      (age) => age >= 0,
    )
    return {
      last_7_days: ages.filter((age) => age < 7).length,
      last_28_days: ages.filter((age) => age < 28).length,
      last_active_days_ago: ages.length ? ages.reduce((latest, age) => Math.min(latest, age)) : null,
    }
  })
const activityTypes = {
  clips: "clips",
  flashcards: "vocabulary",
  kanji: "kanji",
  quiz: "grammar",
  reading: "reading",
  speech: "speech",
  companion: "conversation",
  word_builder: "word_builder",
} as const
const activities = z
  .object({
    items: z.array(z.object({ type: z.string(), description: z.string() })).max(20),
  })
  .transform((data) =>
    data.items
      .filter((item) => item.description === "Completed" && Object.hasOwn(activityTypes, item.type))
      .slice(0, 5)
      .map((item) => activityTypes[item.type as keyof typeof activityTypes]),
  )
const historyLimit = 20
const completedSession = z
  .object({
    config: z.object({ flashcard_type: z.enum(["word", "kanji"]).optional() }),
    ended_at: z.iso.datetime({ offset: true }),
    score: count,
    total: z.int().positive(),
  })
  .refine((row) => row.score <= row.total)
const history = z
  .object({
    sessions: z.array(z.unknown()).max(historyLimit),
  })
  .transform((data) =>
    data.sessions
      .flatMap((row) => {
        const result = completedSession.safeParse(row)
        return result.success ? [result.data] : []
      })
      .sort((a, b) => Date.parse(b.ended_at) - Date.parse(a.ended_at)),
  )

function excerpt(length: number) {
  return z.string().transform((text) =>
    text
      .replace(/<[^>]*>/g, " ")
      .replace(/(?:\w+:\/\/|www\.)\S+|\S+@\S+/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, length),
  )
}

const word = z.object({
  kanji: excerpt(80).nullish(),
  kana: excerpt(80),
  english: excerpt(180),
  part_of_speech: excerpt(50).optional(),
  jlpt: level.nullable().catch(null),
})
const dictionary = z.object({ items: z.array(word).max(50) })
const savedWords = z
  .object({
    items: z.array(word.extend({ exact_match: z.boolean() })).max(5),
    has_more: z.boolean(),
  })
  .refine((page) => !page.has_more || page.items.length === 5)

const pattern = z.object({
  key: excerpt(100),
  base_form: excerpt(100),
  structure: excerpt(220).nullish(),
  level: z.string().regex(/^N[1-5]$/),
})
const grammarList = z
  .array(pattern.extend({ id: z.int().positive(), is_learned: z.boolean().optional() }))
  .nullable()
const detail = z.object({
  details: z.object({ meaning: excerpt(240).nullish() }).nullish(),
  examples: z.array(z.object({ japanese: excerpt(160), english: excerpt(160) })).nullish(),
})

function studyReader(token: string, signal: AbortSignal, timeout = 5_000) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeout)])
  async function read<T>(path: string, schema: z.ZodType<T>) {
    const response = await fetch(serviceUrl("langportal", "/api/langportal/" + path), {
      headers: { Authorization: "Bearer " + token },
      signal: deadline,
      cache: "no-store",
      redirect: "error",
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error("Study data unavailable")
    }
    return schema.parse(await response.json())
  }
  async function optional<T>(path: string, schema: z.ZodType<T>) {
    try {
      return await read(path, schema)
    } catch {
      signal.throwIfAborted()
      return null
    }
  }
  return { read, optional }
}

type StudyReader = ReturnType<typeof studyReader>
type StudyPreferences = z.infer<typeof settings>

export async function readStudyPreferences(token: string, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!token.trim()) return null
  return studyReader(token, signal, 1_500).optional("users/me/settings", settings)
}

function recentScores(data: z.infer<typeof history> | null, type?: "word" | "kanji") {
  if (!data) return null
  return data
    .filter((row) => !type || row.config.flashcard_type === type)
    .slice(0, 3)
    .map(({ score, total }) => ({ score, total }))
}

async function progress({ optional }: StudyReader, profile?: StudyPreferences | null) {
  const scores = (topic: string) => optional(topic + "/history?page=1&pageSize=" + historyLimit, history)
  const [preferences, reviews, words, days, recent, cards, grammar, reading] = await Promise.all([
    profile === undefined ? optional("users/me/settings", settings) : profile,
    optional("dashboard/quick-stats", stats),
    optional("dashboard/study_progress", vocabulary),
    optional("dashboard/activity_dates", calendar),
    optional("dashboard/recent_activities?limit=20", activities),
    scores("flashcards"),
    scores("grammar"),
    scores("reading"),
  ])
  if (!reviews && !words && !days && !recent && !cards && !grammar && !reading) {
    throw new Error("Study progress unavailable")
  }
  return {
    current_jlpt_level: preferences?.current_jlpt_level ?? null,
    daily_review_target: preferences?.daily_review_target ?? null,
    hide_english: preferences?.hide_english ?? null,
    ui_language: preferences?.ui_language ?? null,
    items_in_review: reviews?.items_in_review ?? null,
    reviews_completed_today: reviews?.reviews_completed_today ?? null,
    daily_review_progress: reviews?.daily_review_progress ?? reviews?.reviews_completed_today ?? null,
    review_counts: reviews?.review_counts ?? null,
    study_streak_days: reviews?.study_streak_days ?? null,
    total_sessions_completed: reviews?.total_sessions_completed ?? null,
    total_words_studied: words?.total_words_studied ?? null,
    total_available_words: words?.total_available_words ?? null,
    activity_days: days,
    recent_completed_activities: recent,
    recent_scores: {
      vocabulary: recentScores(cards, "word"),
      kanji: recentScores(cards, "kanji"),
      grammar: recentScores(grammar),
      reading: recentScores(reading),
    },
  }
}

function matches<T>(items: T[], query: string, fields: (item: T) => (string | null | undefined)[]) {
  const needle = query.toLowerCase()
  return items
    .map((item) => {
      const values = fields(item).map((field) => field?.normalize("NFKC").toLowerCase())
      const rank = values.includes(needle) ? 0 : values.some((value) => value?.startsWith(needle)) ? 1 : 2
      return { item, rank }
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 5)
    .map(({ item }) => item)
}

function wordFields(entry: z.infer<typeof word>) {
  return [entry.kana, entry.kanji, entry.english]
}

async function lookupSavedWord({ read }: StudyReader, query: string) {
  const params = new URLSearchParams({ q: query })
  const { items, has_more } = await read("words/saved?" + params, savedWords)
  return { words: items, partial: has_more }
}

async function lookupGrammar({ read, optional }: StudyReader, query: string) {
  const list = await read("grammar", grammarList)
  const fields = (point: z.infer<typeof pattern>) => [point.key, point.base_form, point.structure]
  const candidates = (list ?? []).filter((point) =>
    fields(point).some((field) => field?.normalize("NFKC").toLowerCase().includes(query.toLowerCase())),
  )
  const points = matches(candidates, query, fields)
  if (!points.length) return { grammar: [] }
  const first = await optional("grammar/" + points[0].id, detail)
  return {
    grammar: points.map(({ key, base_form, level, structure, is_learned }, index) => ({
      key,
      base_form,
      level,
      structure,
      is_learned,
      ...(index === 0 && first && { meaning: first.details?.meaning, example: first.examples?.[0] }),
    })),
  }
}

export async function runStudyTool(
  name: string,
  args: unknown,
  token: string,
  signal: AbortSignal,
  profile?: StudyPreferences | null,
): Promise<unknown> {
  signal.throwIfAborted()
  if (!token.trim()) return { error: "Study data unavailable" }
  const reader = studyReader(token, signal)
  const invalid = { error: "Invalid study tool or arguments" }
  try {
    switch (name) {
      case "study_progress":
        if (!noArgs.safeParse(args).success) return invalid
        return await progress(reader, profile)
      case "recent_grammar": {
        if (!noArgs.safeParse(args).success) return invalid
        const grammar = await reader.read("grammar/recent?limit=5", z.array(pattern).max(5).nullable())
        return { grammar: grammar ?? [] }
      }
      case "lookup_grammar":
      case "lookup_saved_word":
      case "lookup_word": {
        const parsed = searchArgs.safeParse(args)
        if (!parsed.success) return invalid
        const { query } = parsed.data
        if (name === "lookup_grammar") return await lookupGrammar(reader, query)
        if (name === "lookup_saved_word") return await lookupSavedWord(reader, query)
        const params = new URLSearchParams({ q: query, limit: "50" })
        const { items } = await reader.read("words/search?" + params, dictionary)
        return { words: matches(items, query, wordFields) }
      }
      default:
        return invalid
    }
  } catch {
    signal.throwIfAborted()
    return { error: "Study data unavailable" }
  }
}
