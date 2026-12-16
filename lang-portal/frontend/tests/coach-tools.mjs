import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { mock, test } from "node:test"

registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "./service-url" ? "./service-url.ts" : specifier, context)
  },
})
mock.module("server-only", { exports: {} })
const { readStudyPreferences, runStudyTool } = await import("../lib/server/coach-tools.ts")
process.env.GO_BACKEND_URL = "https://go.example.test"
const prefix = "/api/langportal/"
const settings = { current_jlpt_level: 5, daily_review_target: 18, ui_language: "ja", hide_english: true }
const rawSettings = {
  ...settings,
  user_id: 91,
  timezone: "UTC",
  clerk_id: "personal",
  email: "learner@example.test",
}
const signal = () => new AbortController().signal
const word = { kanji: "空", kana: "そら", english: "sky", jlpt: 5, exact_match: true }
const entry = { ...word, id: 723, audio_path: "/private", correct_count: 2 }

function transport(t, serve) {
  return t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, process.env.GO_BACKEND_URL)
    assert.ok(url.pathname.startsWith(prefix))
    assert.equal(options.cache, "no-store")
    assert.equal(options.redirect, "error")
    assert.equal(options.method ?? "GET", "GET")
    assert.equal(options.body, undefined)
    assert.ok(options.signal instanceof AbortSignal)
    const result = serve(url.pathname.slice(prefix.length), url.searchParams, options.headers.Authorization)
    return result instanceof Response ? result : Response.json(result)
  })
}

test("Mochi receives only valid teaching settings across all five JLPT levels", async (t) => {
  const network = transport(t, (path, query, auth) => {
    assert.equal(path, "users/me/settings")
    assert.equal(query.size, 0)
    return { ...rawSettings, current_jlpt_level: Number(auth.at(-1)) }
  })
  for (let level = 1; level <= 5; level++) {
    assert.deepEqual(await readStudyPreferences("learner-" + level, signal()), {
      ...settings,
      current_jlpt_level: level,
    })
  }
  assert.equal(await readStudyPreferences("learner-6", signal()), null)
  assert.equal(await readStudyPreferences("", signal()), null)
  assert.equal(network.mock.callCount(), 6)
})

test("progress separates started and completed practice, scopes all calls and limits calendar and score output", async (t) => {
  const counts = { vocabulary: 1, kanji: 3, grammar: 5, reading: 0 }
  const date = (days) => new Date(Date.UTC(2026, 11, 12 - days)).toISOString()
  t.mock.method(Date, "now", () => Date.parse(date(0)) - 120_000)
  const session = (days, score, type = "word") => ({
    config: { flashcard_type: type, group_id: 91 },
    score,
    total: 7,
    ended_at: date(days),
    questions: ["private"],
    id: 3737,
  })
  const history = [
    session(5, 2),
    session(0, 8),
    session(1, 4),
    session(4, 0),
    session(10, 1),
    session(2, 7, "kanji"),
    { ...session(0, 4), ended_at: null },
    { ...session(0, 6), ended_at: "not a date" },
    { ...session(0, 1), score: null },
    { ...session(0, 0), total: 0 },
  ]
  const network = transport(t, (path, query, auth) => {
    assert.equal(auth, "Bearer learner-A")
    if (path.endsWith("/history")) assert.equal(query.get("pageSize"), "20")
    switch (path) {
      case "dashboard/quick-stats":
        return {
          items_in_review: 9,
          reviews_completed_today: 7,
          daily_review_progress: 10,
          review_counts: counts,
          total_sessions_completed: 12,
          total_study_sessions: 45,
          study_streak_days: 3,
          success_rate: 76,
          private: "secret",
        }
      case "dashboard/study_progress":
        return { total_words_studied: 7, total_available_words: 5000 }
      case "dashboard/activity_dates":
        return {
          today: date(0).slice(0, 10),
          dates: [-1, 7, 0, 1, 1, 2, 6, 27, 28].map((day) => date(day).slice(0, 10)),
        }
      case "dashboard/recent_activities":
        return {
          items: [
            { type: "kanji", description: "Started" },
            { type: "quiz", description: "Completed", id: 34, name: "private" },
            { type: "chat", description: "Conversation practice" },
            { type: "personal", description: "Completed" },
            { type: "companion", description: "Completed" },
          ],
        }
      case "flashcards/history":
        return { sessions: history }
      case "grammar/history":
        return { sessions: [{ ...session(2, 0), config: {} }] }
      case "reading/history":
        return { sessions: [] }
      default:
        throw new Error("Unexpected endpoint")
    }
  })
  assert.deepEqual(await runStudyTool("study_progress", {}, "learner-A", signal(), settings), {
    ...settings,
    items_in_review: 9,
    reviews_completed_today: 7,
    daily_review_progress: 10,
    review_counts: counts,
    study_streak_days: 3,
    total_sessions_completed: 12,
    total_words_studied: 7,
    total_available_words: 5000,
    activity_days: { last_7_days: 4, last_28_days: 6, last_active_days_ago: 0 },
    recent_completed_activities: ["grammar", "conversation"],
    recent_scores: {
      vocabulary: [
        { score: 4, total: 7 },
        { score: 0, total: 7 },
        { score: 2, total: 7 },
      ],
      kanji: [{ score: 7, total: 7 }],
      grammar: [{ score: 0, total: 7 }],
      reading: [],
    },
  })
  assert.equal(network.mock.callCount(), 7)
})

test("unavailable and inconsistent records stay unknown, distinct from zero activity", async (t) => {
  transport(t, (path) => {
    if (path === "dashboard/quick-stats")
      return {
        items_in_review: 1,
        review_counts: { vocabulary: 0, kanji: 0, grammar: 0, reading: 0 },
        total_sessions_completed: 0,
        total_study_sessions: 1,
        study_streak_days: 0,
      }
    if (path === "dashboard/study_progress") return { total_words_studied: 33, total_available_words: 2 }
    if (path === "dashboard/activity_dates") return { dates: [] }
    if (path === "users/me/settings") return { ...rawSettings, ui_language: "private" }
    return new Response("", { status: 503 })
  })
  const data = await runStudyTool("study_progress", {}, "learner-A", signal())
  assert.equal(data.current_jlpt_level, 5)
  assert.equal(data.ui_language, null)
  assert.equal(data.review_counts, null)
  assert.equal(data.items_in_review, null)
  assert.equal(data.reviews_completed_today, null)
  assert.equal(data.total_words_studied, null)
  assert.deepEqual(data.recent_scores, { vocabulary: null, kanji: null, grammar: null, reading: null })
  assert.deepEqual(data.activity_days, { last_7_days: 0, last_28_days: 0, last_active_days_ago: null })
})

test("daily progress keeps an explicit zero distinct from a missing count", async (t) => {
  transport(t, (path, query, auth) => {
    if (path !== "dashboard/quick-stats") return new Response("", { status: 503 })
    return {
      items_in_review: 2,
      review_counts: { vocabulary: 0, kanji: 2, grammar: 0, reading: 0 },
      total_sessions_completed: 3,
      total_study_sessions: 4,
      study_streak_days: 2,
      ...(auth === "Bearer learner-A" ? { reviews_completed_today: 0 } : {}),
    }
  })
  const read = (token) => runStudyTool("study_progress", {}, token, signal(), settings)
  assert.equal((await read("learner-A")).reviews_completed_today, 0)
  assert.equal((await read("learner-B")).reviews_completed_today, null)
})

test("one saved-word request per learner strips IDs and private fields", async (t) => {
  const calls = []
  transport(t, (path, query, auth) => {
    assert.equal(path, "words/saved")
    assert.deepEqual([...query], [["q", "空"]])
    calls.push(auth)
    const items = auth === "Bearer learner-A" ? [{ ...entry, user_id: 91, group_name: "private" }] : []
    return { items, has_more: false }
  })
  const search = (token) => runStudyTool("lookup_saved_word", { query: "空" }, token, signal())
  assert.deepEqual(await Promise.all([search("learner-A"), search("learner-B")]), [
    { words: [word], partial: false },
    { words: [], partial: false },
  ])
  assert.deepEqual(calls.sort(), ["Bearer learner-A", "Bearer learner-B"])
})

test("saved searches respect the Go result limit and reject legacy dictionary or invalid responses", async (t) => {
  const words = [
    word,
    ...["空港", "空色", "空気", "青空"].map((kanji) => ({ ...word, kanji, exact_match: false })),
  ]
  const replies = [
    { items: words, has_more: true },
    { items: [entry], total: 1 },
    { items: [], has_more: true },
    { items: [...words, word], has_more: true },
    new Response(null, { status: 404 }),
  ]
  const network = transport(t, () => replies.shift())
  const search = () => runStudyTool("lookup_saved_word", { query: "空" }, "learner-A", signal())
  assert.deepEqual(await search(), { words, partial: true })
  for (let i = 0; i < 4; i++) assert.ok((await search()).error)
  assert.equal(network.mock.callCount(), 5)
})

test("invalid requests, missing credentials and cancellations stop before personal data access", async (t) => {
  const network = transport(t, () => new Response(null, { status: 401 }))
  for (const args of [
    { query: "空", group_id: 1 },
    { query: "空%" },
    { query: "空&user_id=2" },
    { query: "字".repeat(65) },
  ]) {
    assert.ok((await runStudyTool("lookup_saved_word", args, "learner-A", signal())).error)
  }
  assert.ok((await runStudyTool("study_progress", { user_id: 1 }, "learner-A", signal())).error)
  assert.ok((await runStudyTool("lookup_saved_word", { query: "空" }, "", signal())).error)
  await assert.rejects(readStudyPreferences("learner-A", AbortSignal.abort()), { name: "AbortError" })
  assert.equal(network.mock.callCount(), 0)
  assert.equal(await readStudyPreferences("learner-A", signal()), null)
  assert.ok((await runStudyTool("study_progress", {}, "learner-A", signal(), settings)).error)
  assert.ok((await runStudyTool("lookup_saved_word", { query: "空" }, "learner-A", signal())).error)
})
