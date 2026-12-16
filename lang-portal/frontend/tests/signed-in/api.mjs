import { library } from "./library-api.mjs"
export { ApiError } from "../../lib/api-client.ts"

const { firstVisit, due = 3, failStats, failSave, failGoal, failPreferences, name = "Aki" } = window.scenario
const user = { id: 42, display_name: name, favorite_group_id: window.scenario.noGroups ? null : 111 }
let settings = {
  user_id: user.id,
  current_jlpt_level: 4,
  daily_review_target: 15,
  timezone: "Asia/Tokyo",
  hide_english: !!window.scenario.hideEnglish,
  ui_language: "en",
}
const date = new Date().toISOString()
const history = firstVisit
  ? []
  : Array.from({ length: 6 }, (_, i) => ({
      id: 77 + i,
      type: "grammar",
      name: "Grammar",
      description: "Completed",
      score: 4,
      total: 5,
      created_at: date,
    }))
const shelf = library(user, date)
const alternate = {
  user: { id: 99, display_name: "Ren", favorite_group_id: null },
  settings: {
    ...settings,
    user_id: 99,
    current_jlpt_level: window.scenario.alternateLevel ?? 1,
    daily_review_target: 7,
  },
}
const calls = (window.calls = [])
const outfits = new Map()
const adjustments = new Map()
let cloudTranscription = false
let transcriptChecked = false
const items = [
  { id: "sakura", slot: "headwear", points: 0 },
  { id: "captain", slot: "headwear", points: 20 },
  { id: "crown", slot: "headwear", points: 100 },
  { id: "bow", slot: "neckwear", points: 5 },
  { id: "scarf", slot: "neckwear", points: 40 },
  { id: "headphones", slot: "neckwear", points: 70 },
]

function mochi(patch) {
  const { userId = "mock-learner", plan, mochiPoints = 20, failOutfit } = window.scenario
  if (plan === "visitor") throw Object.assign(Error("Sign in required"), { status: 401 })
  const points = userId === "alternate" ? 0 : mochiPoints
  if (patch) {
    for (const slot of ["headwear", "neckwear"]) {
      if (
        patch[slot] !== "none" &&
        !items.some((item) => item.slot === slot && item.id === patch[slot] && item.points <= points)
      ) {
        throw Object.assign(Error("Item not unlocked"), { status: 403 })
      }
    }
    if (
      failOutfit &&
      calls.filter((call) => call.method === "put" && call.path === "/api/langportal/mochi").length === 1
    ) {
      throw Error("Lost connection")
    }
    outfits.set(userId, { headwear: patch.headwear, neckwear: patch.neckwear })
  }
  return { points, items, headwear: "none", neckwear: "none", ...outfits.get(userId) }
}

const invitations = new Map()
function currentPlan() {
  const { userId = "mock-learner", plan, trialEndsAt, trialUsed } = window.scenario
  const end = invitations.get(userId) ?? (userId === "mock-learner" && trialEndsAt)
  if (end && Date.parse(end) > Date.now()) return { plan: "pro", trial_ends_at: end }
  return { plan, trial_used: !!end || (userId === "mock-learner" && trialUsed) }
}

const api = {
  async get(path) {
    if (path === "/api/langportal/subscription/usage") return { plan: "pro", session_count: 0 }
    calls.push({ method: "get", path })
    const { pathname } = new URL(path, location.href)
    if (pathname.startsWith("/api/langportal/clips/")) {
      if (pathname.endsWith("/library")) {
        const pending =
          window.scenario.pendingClip && !transcriptChecked && window.scenario.userId !== "alternate"
        return {
          total: window.scenario.userId === "alternate" || pending ? 0 : 2,
          series: [],
          due: 0,
          pending: pending ? 1 : 0,
        }
      }
      if (pathname.endsWith("/transcripts"))
        return {
          line: transcriptChecked
            ? null
            : {
                id: 22,
                series: "Sounds",
                title: "First steps",
                season: 1,
                episode: 2,
                duration_ms: 1000,
                japanese: "学校です。",
                english: "School.",
                updated_at: "2026-05-01T00:00:00Z",
              },
        }
      if (pathname.endsWith("/links"))
        return {
          links:
            window.scenario.userId === "alternate"
              ? []
              : [{ id: 7, name: "Study room", clips: 2, cloud_transcription: cloudTranscription }],
        }
      if (pathname.endsWith("/moments")) return { moments: [] }
      if (pathname.endsWith("/22/playback")) return { url: "/lessons/hiragana-0.mp3" }
    }
    switch (pathname) {
      case "/api/langportal/subscription/plan":
        return currentPlan()
      case "/api/langportal/mochi":
        if (window.scenario.failWardrobe && calls.filter((call) => call.path === path).length === 1) {
          throw Object.assign(Error("Wardrobe unavailable"), { status: 403 })
        }
        return mochi()
      case "/api/langportal/users/me":
        return window.scenario.userId === "alternate"
          ? alternate
          : { user: { ...user, email: window.scenario.email }, settings }
      case "/api/langportal/users/me/settings":
        if (window.scenario.userId === "alternate") return alternate.settings
        if (failPreferences && calls.filter((call) => call.path === path).length === 1) {
          throw Object.assign(Error("Preferences unavailable"), { status: 403 })
        }
        return settings
      case "/api/langportal/dashboard/learning":
        return window.scenario.userId === "alternate"
          ? { activity: [], terms: [] }
          : {
              activity: [
                { subject: "clips", sessions: 4, correct: 12, answers: 18 },
                { subject: "flashcards", sessions: 3, correct: 17, answers: 20 },
                { subject: "quiz", sessions: 2, correct: 7, answers: 10 },
                { subject: "chat", sessions: 1, correct: 0, answers: 0 },
              ],
              furigana: path.endsWith("?furigana=1")
                ? [
                    [{ start: 0, end: 2, kana: "やくそく", level: 5 }],
                    [{ start: 0, end: 1, kana: "そら", level: 5 }],
                  ]
                : undefined,
              terms: [
                { subject: "word", term: "約束", misses: 2, attempts: 4 },
                { subject: "kanji", term: "空", misses: 3, attempts: 6 },
              ],
            }
      case "/api/langportal/dashboard/quick-stats":
        if (failStats && calls.filter((call) => call.path === path).length === 1)
          throw Error("Offline fixture")
        return {
          calendar:
            !window.scenario.olderApi && path.endsWith("?include_calendar=1")
              ? { dates: firstVisit ? [] : [date] }
              : undefined,
          reviews_completed_today: window.scenario.reviewsToday,
          daily_review_progress: adjustments.get(window.scenario.userId) ?? window.scenario.reviewsToday,
          items_in_review: firstVisit ? 0 : due,
          study_streak_days: firstVisit ? 0 : 1,
          total_study_sessions: history.length,
        }
      case "/api/langportal/dashboard/study_progress":
        return { total_words_studied: firstVisit ? 0 : 14, total_available_words: 100 }
      case "/api/langportal/dashboard/recent_activities":
        return { items: firstVisit ? null : history, total: history.length }
      case "/api/langportal/dashboard/activity_dates":
        return { dates: firstVisit ? [] : [date] }
      case "/api/flashcards/courses":
        return window.scenario.courseUnits ? [{ id: 1, name: "MimiKara", level: 1 }] : []
      case "/api/flashcards/courses/1/units":
        return window.scenario.courseUnits
    }
    return shelf("get", path) ?? unexpected(path)
  },
  async put(path, patch) {
    calls.push({ method: "put", path, patch })
    if (path === "/api/langportal/clips/transcripts/22") {
      transcriptChecked = true
      return { saved: true }
    }
    if (path === "/api/langportal/clips/links/7/transcription") {
      cloudTranscription = true
      return { cloud_transcription: true }
    }
    if (path === "/api/langportal/dashboard/daily-progress") {
      if (window.scenario.failCorrection && !window.failedCorrection) {
        window.failedCorrection = true
        throw Error("Offline")
      }
      adjustments.set(window.scenario.userId, patch.count)
      return
    }
    if (path === "/api/langportal/mochi") return mochi(patch)
    if (path === "/api/langportal/users/me/settings") {
      if (failGoal && calls.filter((call) => call.method === "put" && call.path === path).length === 1) {
        throw Error("Lost connection")
      }
      settings = { ...settings, ...patch }
      return settings
    }
    if (path === "/api/langportal/users/me") return { ...user, ...patch }
    return shelf("put", path, patch) ?? unexpected(path)
  },
  async delete(path) {
    calls.push({ method: "delete", path })
    if (path === "/api/langportal/clips/links/7/transcription") {
      cloudTranscription = false
      return { cloud_transcription: false }
    }
    return shelf("delete", path) ?? unexpected(path)
  },
  async post(path, body) {
    if (path === "/api/langportal/subscription/trial/redeem") {
      calls.push({ method: "post", path })
      const { userId = "mock-learner", trialFailure } = window.scenario
      delete window.scenario.trialFailure
      const active = currentPlan()
      const code =
        trialFailure || (active.trial_used ? "TRIAL_USED" : active.plan !== "free" ? "PLAN_ACTIVE" : null)
      if (code) throw Object.assign(Error("Redemption unavailable"), { code })
      const end = new Date()
      end.setUTCMonth(end.getUTCMonth() + 2)
      invitations.set(userId, end.toISOString())
      return currentPlan()
    }
    calls.push({ method: "post", path, body })
    if (path === "/api/langportal/furigana")
      return {
        lines: body.lines.map((line) =>
          line === "週末、何してた？"
            ? [{ start: 0, end: 2, kana: "しゅうまつ", level: 3 }]
            : line === "学校へ行く。"
              ? [
                  { start: 0, end: 2, level: 5, kana: "がっこう" },
                  { start: 3, end: 4, level: 2, kana: "い" },
                ]
              : line === "How do you read 「学校」?"
                ? [{ start: line.indexOf("学校"), end: line.indexOf("学校") + 2, level: 5, kana: "がっこう" }]
                : [],
        ),
      }
    if (path === "/api/langportal/clips/youtube") {
      return body.kind === "playlist"
        ? { items: [{ id: "abcdefghijk", title: "A walk to school", channel: "Studio" }] }
        : {
            items: [
              {
                id: "PL1234567890",
                title: "Japanese stories",
                channel: "Studio",
                channel_id: "UC0123456789012345678901",
              },
            ],
          }
    }
    if (path === "/api/langportal/clips/moments") return { moment: { id: 99, ...body } }
    if (path === "/api/langportal/clips/start") {
      if (body.question_type === "familiar" && window.scenario.noPracticedWords) return { questions: [] }
      const word = body.question_type === "word_meaning"
      const reading = body.question_type === "word_reading"
      const study = window.scenario.clipReadings
      return {
        id: 45,
        questions: [
          {
            id: 22,
            question_type: reading ? "word_reading" : word ? "word_meaning" : "listening",
            question_text: reading
              ? "How do you read 「学校」?"
              : word
                ? "What does 「学校」 mean in English?"
                : "Which line do you hear?",
            answers: reading
              ? ["がっこう", "せんせい"]
              : word
                ? ["school", "weather"]
                : study
                  ? [
                      "学校へ行く。",
                      "一緒に映画を見ませんか。",
                      "ここから駅まで歩きます。",
                      "もう少し待ってください。",
                    ]
                  : ["あ", "い"],
            explanation: word ? "学校（がっこう） · school" : undefined,
            correct_index: 0,
            clip: {
              kind: "video",
              transcribed: true,
              clip_id: 22,
              series: "Sounds",
              title: "First steps",
              duration_ms: 1000,
            },
          },
        ],
      }
    }
    if (path === "/api/langportal/clips/submit") {
      return {
        session_id: 45,
        total: 1,
        correct_count: 1,
        results: [{ question_id: 22, is_correct: true, user_answer: 0, correct_index: 0 }],
      }
    }
    if (path === "/api/quiz-gen/quiz/generate") {
      const next = window.scenario.quizzes?.shift()
      if (!next) return unexpected(path)
      if (next.error) throw Error(next.error)
      return next
    }
    if (path === "/api/flashcards/start") {
      return {
        id: 201,
        cards: window.scenario.practiceCards ?? [
          {
            id: 821,
            question: { kana: "そら", character: "空" },
            correct_index: 1,
            options: ["River", "Sky", "Sea", "Earth"].map((text) => ({ english: text, meanings: text })),
          },
        ],
      }
    }
    if (path === "/api/flashcards/submit") {
      return {
        session_id: 201,
        total: 1,
        correct_count: 0,
        results: [{ card_id: 821, is_correct: false, user_answer: 3, correct_index: 1 }],
      }
    }
    if (/^\/api\/langportal\/(grammar|reading)\/start$/.test(path)) {
      return {
        id: 200,
        questions: window.scenario.practiceQuestions ?? [
          {
            id: 724,
            question_text: "空（　）青いです。",
            answers: ["を", "が", "に", "へ"],
            passage: path.includes("reading")
              ? (window.scenario.passage ?? "<p>今日は晴れです。<br>空が青いです。</p>")
              : null,
            correct_index: 1,
            explanation: "が marks the subject.",
          },
        ],
      }
    }
    if (/^\/api\/langportal\/(grammar|reading)\/submit$/.test(path)) {
      if (failSave && calls.filter((call) => call.path === path).length === 1) throw Error("Lost response")
      return {
        session_id: 200,
        total: 1,
        correct_count: 1,
        results: [{ question_id: 724, is_correct: true, user_answer: 1, correct_index: 1 }],
      }
    }
    return shelf("post", path, body) ?? unexpected(path)
  },
}
function unexpected(path) {
  const error = new Error("Unexpected fixture API request " + path)
  console.error(error)
  throw error
}
export const useApiClient = () => api
