import assert from "node:assert/strict"
import test from "node:test"
import {
  activityLink,
  calendarDays,
  dailyReviewGoal,
  activityResult,
  isCount,
  nextStudy,
  normalizeActivities,
  normalizeDates,
  normalizeStats,
  reviewPath,
  reviewQueues,
  reviewSchedule,
  sessionCount,
} from "../components/dashboard/dashboard-data.ts"

test("a started activity does not replace the first vocabulary set", () => {
  const last = activityLink({ type: "quiz", name: "Grammar Quiz" })
  assert.equal(nextStudy({ subscribed: true, due: 0, firstVisit: true, last }).href, "/study/words")
})

test("review guidance uses the scheduled instant in the learner’s timezone", () => {
  assert.match(reviewSchedule({}), /Save a practice set/)
  assert.match(reviewSchedule({ next_review_at: "bad" }), /Save a practice set/)
  const next = { next_review_at: "2027-01-01T23:30:00Z" }
  assert.match(reviewSchedule({ ...next, review_timezone: "Asia/Tokyo" }), /Jan 2.*8:30/)
  assert.match(reviewSchedule({ ...next, review_timezone: "UTC" }), /Jan 1.*11:30/)
})

test("reviews take priority over the most recent activity", () => {
  const last = activityLink({ type: "quiz", name: "Grammar Quiz" })
  const input = { subscribed: true, firstVisit: false, last }
  assert.equal(nextStudy({ ...input, due: 7 }).href, "/srs-review")
  assert.equal(nextStudy({ ...input, due: 0 }).href, "/study/grammar")
  assert.doesNotMatch(nextStudy(input).message, /caught up/)
})

test("free and expired accounts get a free lesson even with reviews due and paid practice history", () => {
  const last = activityLink({ type: "flashcards", name: "Studied Flashcards" })
  for (const due of [0, 14, undefined]) {
    const options = { subscribed: false, firstVisit: false, due, last }
    assert.equal(nextStudy(options).href, "/learn")
    const lesson = { name: "JLPT N3", slug: "jlpt-n3", heading: "Expressing a point of view" }
    const action = nextStudy({ ...options, lesson })
    assert.equal(action.href, "/learn/jlpt-n3")
    assert.match(action.label, /free lesson/i)
  }
})

test("a first visit has a free path and a JLPT practice path", () => {
  const options = { firstVisit: true, due: 0, level: 2 }
  assert.equal(nextStudy({ ...options, subscribed: false }).href, "/learn")
  const lesson = { name: "JLPT N2", slug: "jlpt-n2", heading: "Reading the news" }
  assert.equal(nextStudy({ ...options, subscribed: false, lesson }).href, "/learn/jlpt-n2")
  const member = nextStudy({ ...options, subscribed: true })
  assert.equal(member.href, "/study/words")
  assert.match(member.message, /JLPT N2/)
})

test("activity links point to a subject and never promise to restore an old session ID", () => {
  assert.equal(activityLink({ type: "flashcards", name: "Studied Kanji" }).href, "/study/kanji")
  assert.equal(activityLink({ type: "reading", name: "Reading" }).href, "/study/reading")
  assert.equal(activityLink({ type: "word_builder", name: "Word Builder" }).href, "/study/word-builder")
  assert.equal(activityLink({ type: "unknown", name: "Unknown" }).href, "/study")
})

test("empty Go slices are a real empty state, broken responses are errors", () => {
  for (const items of [[], null]) {
    assert.deepEqual(normalizeActivities({ items, total: 0 }).items, [])
  }
  assert.throws(() => normalizeActivities({ items: null, total: 2 }))
  assert.throws(() =>
    normalizeActivities({
      total: 1,
      items: [{ id: 4, type: "quiz", name: "Grammar", description: "", created_at: "invalid" }],
    }),
  )
  assert.throws(() => normalizeDates({ dates: ["2026-02-30"] }))
  assert.equal(isCount(0), true)
  for (const invalid of [undefined, null, NaN, -1, 1.2, "0"]) assert.equal(isCount(invalid), false)
})

test("a zero score is saved, unfinished sessions stay unscored", () => {
  const item = { id: 12, type: "grammar", score: 0, total: 3, description: "Completed" }
  assert.equal(activityResult(item).result, "0/3 correct")
  assert.equal(activityResult({ ...item, description: "Started" }).result, "Started")
  for (const score of [4, -1, null, "0", NaN, 1.5]) {
    assert.equal(activityResult({ ...item, score }).result, "Completed")
  }
  assert.equal(activityResult({ ...item, total: 0 }).result, "Completed")
  assert.equal(sessionCount(2, 1), "1 of 2 sessions finished")
  assert.equal(sessionCount(85, 79), "79 of 85 sessions finished")
  assert.equal(sessionCount(1, 0), "0 of 1 session finished")
  assert.equal(sessionCount(85), "85 sessions started")
  assert.equal(sessionCount(0, 0), undefined)
})

test("scores identify reading attempts without leaking into unrelated rows with the same ID", () => {
  const [reading, chat, builder] = [
    { id: 8, type: "reading", name: "Reading Quiz", description: "Completed", score: 2, total: 3 },
    { id: 8, type: "chat", name: "Chat Practice" },
    { id: 8, type: "word_builder", name: "Word Builder", description: "Started" },
  ].map(activityResult)
  assert.equal(reading.href, "/study/reading")
  assert.equal(reading.result, "2/3 correct")
  assert.equal(chat.result, undefined)
  assert.equal(builder.result, "Started")
})

test("28 calendar days stay aligned across New Year and server offsets", () => {
  const { dates, today } = normalizeDates({
    today: "2026-01-03",
    dates: ["2025-12-31T21:00:00-08:00", "2026-01-01", "2026-01-01", "2026-01-03"],
  })
  const days = calendarDays(dates, today)
  assert.equal(days.length, 28)
  assert.equal(days[0].key, "2025-12-07")
  assert.equal(days[0].day.getUTCDay(), 0)
  assert.equal(days[27].key, "2026-01-03")
  assert.deepEqual(
    days.filter((d) => d.studied).map((d) => d.key),
    ["2025-12-31", "2026-01-01", "2026-01-03"],
  )
})

test("the calendar ends on the learner's day even when the device is on another date", () => {
  const { dates, today } = normalizeDates({ today: "2026-12-13", dates: ["2026-12-13"] })
  const days = calendarDays(dates, today)
  assert.equal(days.at(-1).key, "2026-12-13")
  assert.equal(days.at(-1).studied, true)
  assert.equal(days.at(-2).studied, false)
  assert.throws(() => normalizeDates({ today: "2026-02-29", dates: [] }))
})

const empty = { vocabulary: 0, kanji: 0, grammar: 0, reading: 0 }
const stats = {
  items_in_review: 0,
  study_streak_days: 0,
  total_study_sessions: 7,
  total_sessions_completed: 5,
}

test("the daily goal counts completed answers independently of the remaining queue", () => {
  const seven = normalizeStats({ ...stats, reviews_completed_today: 7, review_counts: empty })
  assert.equal(dailyReviewGoal(15, seven.reviews_completed_today), "7 of 15 reviews today")
  assert.equal(dailyReviewGoal(15, 0), "0 of 15 reviews today")
  assert.equal(dailyReviewGoal(1, 1), "1 of 1 review today")
  assert.equal(dailyReviewGoal(15, 18), "18 reviews today · Goal 15")
  assert.equal(dailyReviewGoal(15, normalizeStats(stats).reviews_completed_today), "15 reviews a day")
  assert.equal(dailyReviewGoal(undefined, 2), "Choose your level and daily goal")
  for (const invalid of [null, -1, 1.5, "7"]) {
    assert.throws(() => normalizeStats({ ...stats, reviews_completed_today: invalid }))
  }
})

test("all subject counts agree with the supported total and completed sessions never exceed starts", () => {
  assert.equal(normalizeStats(stats).total_sessions_completed, undefined)
  assert.equal(normalizeStats({ ...stats, review_counts: empty }).total_sessions_completed, 5)
  assert.doesNotThrow(() => normalizeStats({ ...stats, review_counts: empty }))
  assert.throws(() => normalizeStats({ ...stats, total_sessions_completed: 8 }))
  assert.throws(() => normalizeStats({ ...stats, review_counts: { ...empty, grammar: 1 } }))
  assert.throws(() => normalizeStats({ ...stats, review_counts: { ...empty, kanji: -1 } }))
  assert.throws(() => normalizeStats({ ...stats, review_counts: { reading: 0 } }))
})

test("paid review goes straight to the only non-empty subject and skips empty subjects", () => {
  for (const slug of Object.keys(empty)) {
    const counts = { ...empty, [slug]: 3 }
    const options = { subscribed: true, firstVisit: false, due: 3, counts }
    assert.equal(nextStudy(options).href, "/srs-review/" + slug)
    assert.deepEqual(
      reviewQueues(3, counts).map((item) => item.slug),
      [slug],
    )
    assert.equal(nextStudy({ ...options, subscribed: false }).href, "/learn")
  }
  const mixed = { ...empty, grammar: 3, reading: 1 }
  assert.equal(reviewPath(4, mixed), "/srs-review")
  assert.deepEqual(
    reviewQueues(4, mixed).map(({ slug, count }) => [slug, count]),
    [
      ["grammar", 3],
      ["reading", 1],
    ],
  )
  for (const due of [0, undefined]) {
    assert.equal(reviewPath(due, empty), undefined)
    assert.deepEqual(reviewQueues(due, empty), [])
  }
})

test("an earlier stats response with no per-subject counts keeps the subject picker", () => {
  assert.equal(reviewPath(4), "/srs-review")
  assert.deepEqual(
    reviewQueues(4).map((item) => item.slug),
    ["vocabulary", "kanji", "grammar", "reading"],
  )
  assert.ok(reviewQueues(4).every((item) => item.count === undefined))
})

test("recent activity keeps server-confirmed status when the server omits a score", () => {
  const [started, completed, conversation] = [
    { id: 44, type: "reading", name: "Reading Quiz", description: "Started" },
    { id: 45, type: "kanji", name: "Kanji flashcards", description: "Completed" },
    { id: 46, type: "companion", name: "Conversation", description: "Completed" },
  ].map(activityResult)
  assert.equal(started.result, "Started")
  assert.equal(completed.result, "Completed")
  assert.equal(completed.href, "/study/kanji")
  assert.equal(conversation.href, "/study/companion-study")
})

test("old activity labels keep the correct practice destination", () => {
  assert.equal(activityResult({ type: "quiz", name: "Reading quiz" }).href, "/study/reading")
  assert.equal(activityResult({ type: "flashcards", name: "Kanji flashcards" }).href, "/study/kanji")
  assert.equal(activityResult({ type: "quiz", name: "Grammar Quiz" }).href, "/study/grammar")
})

test("finished introductions lead to a new activity without overriding a changed goal or a paid review", () => {
  const beginner = { level: 0, heading: "Your first five hiragana" }
  const course = { level: 5, heading: "The world around you" }
  const options = { subscribed: false, firstVisit: true, level: 5, due: 1 }
  assert.equal(nextStudy({ ...options, completedIntroduction: beginner }).href, "/learn/jlpt-n5")
  assert.equal(nextStudy({ ...options, completedIntroduction: course }).href, "/study/courses")
  assert.equal(nextStudy({ ...options, completedIntroduction: course, level: 2 }).href, "/learn")
  assert.equal(nextStudy({ ...options, completedIntroduction: course, subscribed: true }).href, "/srs-review")
})

test("clip outcomes remain distinct from flashcards and open the due set", () => {
  const counts = { vocabulary: 0, kanji: 0, grammar: 0, reading: 0, clips: 3 }
  assert.equal(reviewPath(3, counts), "/study/clips?review=due")
  assert.equal(activityLink({ type: "clips" }).href, "/study/clips")
  assert.equal(
    activityResult({ id: 1, type: "clips", description: "Completed", score: 3, total: 4 }).result,
    "3/4 correct",
  )
})
