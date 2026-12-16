import { library } from "./library-api.mjs"
import { ApiClient, ApiError } from "../../lib/api-client.ts"
export { ApiError }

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
      description: "Lesson",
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
const purchases = new Map()
const catalog = [
  { id: "sakura", slot: "headwear", points: 0, kind: "milestone" },
  { id: "captain", slot: "headwear", points: 20, kind: "milestone" },
  { id: "crown", slot: "headwear", points: 100, kind: "milestone" },
  { id: "bow", slot: "neckwear", points: 5, kind: "milestone" },
  { id: "scarf", slot: "neckwear", points: 40, kind: "milestone" },
  { id: "headphones", slot: "neckwear", points: 70, kind: "milestone" },
  { id: "sprout", slot: "headwear", points: 12, kind: "shop" },
  { id: "riceball", slot: "headwear", points: 25, kind: "shop" },
  { id: "beret", slot: "headwear", points: 45, kind: "shop" },
  { id: "chef", slot: "headwear", points: 60, kind: "shop" },
  { id: "frog", slot: "headwear", points: 85, kind: "shop" },
  { id: "straw", slot: "headwear", points: 110, kind: "shop" },
  { id: "wizard", slot: "headwear", points: 180, kind: "shop" },
  { id: "fox", slot: "headwear", points: 250, kind: "shop" },
  { id: "bandana", slot: "neckwear", points: 15, kind: "shop" },
  { id: "sailor", slot: "neckwear", points: 35, kind: "shop" },
  { id: "camera", slot: "neckwear", points: 65, kind: "shop" },
  { id: "lucky", slot: "neckwear", points: 95, kind: "shop" },
  { id: "cape", slot: "neckwear", points: 145, kind: "shop" },
  { id: "wings", slot: "neckwear", points: 220, kind: "shop" },
  { id: "chick", slot: "friend", points: 30, kind: "shop" },
  { id: "teru", slot: "friend", points: 55, kind: "shop" },
  { id: "fish", slot: "friend", points: 80, kind: "shop" },
  { id: "bunny", slot: "friend", points: 125, kind: "shop" },
  { id: "firefly", slot: "friend", points: 170, kind: "shop" },
  { id: "dragon", slot: "friend", points: 320, kind: "shop" },
  { id: "fuji", slot: "scene", points: 25, kind: "shop" },
  { id: "sakura_river", slot: "scene", points: 55, kind: "shop" },
  { id: "bamboo", slot: "scene", points: 80, kind: "shop" },
  { id: "lanterns", slot: "scene", points: 115, kind: "shop" },
  { id: "seaside", slot: "scene", points: 155, kind: "shop" },
  { id: "star_festival", slot: "scene", points: 220, kind: "shop" },
]

function mochi(patch) {
  const { userId = "mock-learner", plan, mochiPoints = 20, failOutfit } = window.scenario
  if (plan === "visitor") throw Object.assign(Error("Sign in required"), { status: 401 })
  const lifetime = userId === "alternate" ? 0 : mochiPoints
  const paid = purchases.get(userId) ?? new Set()
  const points = lifetime - catalog.filter((i) => paid.has(i.id)).reduce((sum, i) => sum + i.points, 0)
  const items = catalog
    .filter((i) => !window.scenario.legacyMochi || i.slot !== "scene")
    .map((i) => ({
      ...i,
      owned: i.kind === "milestone" ? i.points <= lifetime : paid.has(i.id),
    }))
  if (patch?.item_id) {
    const item = items.find((i) => i.id === patch.item_id && i.kind === "shop")
    if (!item || (!item.owned && points < item.points))
      throw Object.assign(Error("Insufficient points"), { status: 409 })
    if (window.scenario.failPurchase) {
      delete window.scenario.failPurchase
      throw Error("Lost connection")
    }
    paid.add(item.id)
    purchases.set(userId, paid)
    return mochi()
  }
  if (patch) {
    const slots = new Set(items.map((item) => item.slot))
    if (Object.keys(patch).some((key) => !slots.has(key))) throw Error("Unknown outfit slot")
    for (const slot of slots) {
      if (
        patch[slot] !== "none" &&
        !items.some((item) => item.slot === slot && item.id === patch[slot] && item.owned)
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
    outfits.set(userId, { ...patch })
  }
  return {
    points,
    lifetime_points: lifetime,
    items,
    friend: "none",
    headwear: "none",
    neckwear: "none",
    ...(window.scenario.legacyMochi ? {} : { scene: "none" }),
    ...outfits.get(userId),
  }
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
    calls.push({ method: "get", path })
    const { pathname } = new URL(path, location.href)
    switch (pathname) {
      case "/api/writing/kanji/random":
        return window.scenario.kanji
      case "/api/langportal/words/random":
        return { japanese: "二", english: "two" }
      case "/api/writing/random-sentence":
        return { sentence: "二つです。", english: "There are two." }
      case "/api/langportal/subscription/usage":
      case "/api/langportal/subscription/check-limit":
        return { plan: currentPlan().plan, can_start: true }
      case "/api/langportal/subscription/plan":
        return currentPlan()
      case "/api/langportal/mochi":
        if (window.scenario.failWardrobe && calls.filter((call) => call.path === path).length === 1) {
          throw Object.assign(Error("Wardrobe unavailable"), { status: 403 })
        }
        return mochi()
      case "/api/langportal/users/me":
        return window.scenario.userId === "alternate" ? alternate : { user: { ...user }, settings }
      case "/api/langportal/users/me/settings":
        if (window.scenario.userId === "alternate") return alternate.settings
        if (failPreferences && calls.filter((call) => call.path === path).length === 1) {
          throw Object.assign(Error("Preferences unavailable"), { status: 403 })
        }
        return settings
      case "/api/langportal/dashboard/quick-stats":
        if (failStats && calls.filter((call) => call.path === path).length === 1)
          throw Error("Offline fixture")
        return {
          reviews_completed_today: window.scenario.reviewsToday,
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
      case "/api/langportal/grammar/history":
        return { sessions: history.map(({ id }) => ({ id, score: 4, total: 5, config: {}, ended_at: date })) }
      case "/api/flashcards/courses":
        return []
    }
    return shelf("get", path) ?? unexpected(path)
  },
  async put(path, patch) {
    calls.push({ method: "put", path, patch })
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
    return shelf("delete", path) ?? unexpected(path)
  },
  async post(path, body, options) {
    if (path === "/api/companion-study/call") {
      return new ApiClient(async () => "synthetic-learner").post(path, body, options)
    }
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
    if (path === "/api/langportal/mochi/purchase") return mochi(body)
    if (path === "/api/analyze-speech") return { success: true, analysis: "You used に correctly." }
    if (path === "/api/generate-image") return { imageUrl: "/mochi/think.svg", model: "fixture" }
    if (path === "/api/speech-study/save" || path === "/api/companion-study/save") {
      const result = window.scenario.voiceSaves?.shift()
      if (result === "error") throw Error("Lost response")
      return { success: true, session_id: result === "mismatch" ? "other" : body.session_id }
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
        cards: [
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
        questions: [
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
      const answer = body.answers[0].answer
      return {
        session_id: 200,
        total: 1,
        correct_count: Number(answer === 1),
        results: [{ question_id: 724, is_correct: answer === 1, user_answer: answer, correct_index: 1 }],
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
