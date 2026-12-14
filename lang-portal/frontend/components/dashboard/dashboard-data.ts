import type {
  ActivityDatesResponse,
  RecentActivitiesResponse,
  RecentActivity,
  QuickStats,
  ReviewCounts,
} from "@/types/api"
import type { IntroLesson } from "@/lib/intro-lessons"

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

const queues = [
  { slug: "vocabulary", label: "Vocabulary", japanese: "言葉" },
  { slug: "kanji", label: "Kanji", japanese: "漢字" },
  { slug: "grammar", label: "Grammar", japanese: "文法" },
  { slug: "reading", label: "Reading", japanese: "読解" },
] as const

export function normalizeStats(stats: QuickStats) {
  const {
    items_in_review: due,
    total_study_sessions: total,
    total_sessions_completed: completed,
    review_counts: counts,
  } = stats
  if (
    !isCount(due) ||
    !isCount(stats.study_streak_days) ||
    !isCount(total) ||
    (stats.reviews_completed_today !== undefined && !isCount(stats.reviews_completed_today)) ||
    (completed !== undefined && (!isCount(completed) || completed > total))
  ) {
    throw new Error("Invalid study statistics")
  }
  if (
    counts !== undefined &&
    (!counts ||
      queues.some(({ slug }) => !isCount(counts[slug])) ||
      (counts.clips !== undefined && !isCount(counts.clips)) ||
      queues.reduce((sum, { slug }) => sum + counts[slug], counts.clips ?? 0) !== due)
  ) {
    throw new Error("Inconsistent review counts")
  }
  return counts ? stats : { ...stats, total_sessions_completed: undefined }
}

export function dailyReviewGoal(target?: number, completed?: number) {
  if (!target) return "Choose your level and daily goal"
  const goal = `${target} ${target === 1 ? "review" : "reviews"}`
  if (completed === undefined) return `${goal} a day`
  if (completed > target) return `${completed} reviews today · Goal ${target}`
  return `${completed} of ${goal} today`
}

export function reviewQueues(due?: number, counts?: ReviewCounts) {
  if (!due) return []
  const available = queues
    .filter(({ slug }) => !counts || counts[slug] > 0)
    .map((queue) => ({ ...queue, count: counts?.[queue.slug], href: `/srs-review/${queue.slug}` }))
  return counts?.clips
    ? [
        ...available,
        {
          slug: "clips",
          label: "Clips",
          japanese: "動画",
          count: counts.clips,
          href: "/study/clips?review=due",
        },
      ]
    : available
}

export function reviewPath(due?: number, counts?: ReviewCounts) {
  const available = reviewQueues(due, counts)
  if (!available.length) return undefined
  return available.length === 1 ? available[0].href : "/srs-review"
}

export function normalizeActivities(data: RecentActivitiesResponse) {
  if (data.items === null && data.total === 0) return { ...data, items: [] }
  if (
    !isCount(data.total) ||
    !Array.isArray(data.items) ||
    !data.items.every(
      (item) =>
        isCount(item?.id) &&
        typeof item.type === "string" &&
        typeof item.name === "string" &&
        typeof item.description === "string" &&
        typeof item.created_at === "string" &&
        Number.isFinite(Date.parse(item.created_at)),
    )
  ) {
    throw new Error("Invalid recent activity")
  }
  return data
}

function activityDate(value: string) {
  const key = value.slice(0, 10)
  const date = new Date(`${key}T00:00:00Z`)
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== key) {
    throw new Error("Invalid activity date")
  }
  return key
}

export function normalizeDates(data: ActivityDatesResponse) {
  if (!Array.isArray(data.dates)) throw new Error("Invalid activity dates")
  return { today: activityDate(data.today ?? new Date().toISOString()), dates: data.dates.map(activityDate) }
}

export function calendarDays(dates: string[], today: string) {
  const active = new Set(dates)
  const end = Date.parse(`${today}T00:00:00Z`)

  return Array.from({ length: 28 }, (_, index) => {
    const day = new Date(end - (27 - index) * 86_400_000)
    const key = day.toISOString().slice(0, 10)
    return { day, key, studied: active.has(key) }
  })
}

type ActivityLink = {
  title: string
  href: string
  sessionType?: "chat" | "drawing" | "speech" | "agent" | "companion-study"
}

const activities: Record<string, ActivityLink> = {
  clips: { title: "Clips", href: "/study/clips" },
  words: { title: "Vocabulary", href: "/study/words" },
  kanji: { title: "Kanji", href: "/study/kanji" },
  grammar: { title: "Grammar", href: "/study/grammar" },
  reading: { title: "Reading", href: "/study/reading" },
  word_builder: { title: "Word builder", href: "/study/word-builder" },
  chat: { title: "Chat tutor", href: "/study/chat", sessionType: "chat" },
  drawing: { title: "Handwriting", href: "/study/drawing", sessionType: "drawing" },
  speech: { title: "Speech", href: "/study/speech", sessionType: "speech" },
  agent: { title: "Study planner", href: "/study/agent", sessionType: "agent" },
  companion: { title: "Conversation", href: "/study/companion-study", sessionType: "companion-study" },
  achievement: { title: "Achievement", href: "/study" },
}

export function activityLink(item: { type: string; name: string }): ActivityLink {
  switch (item.type) {
    case "quiz":
      return /reading/i.test(item.name) ? activities.reading : activities.grammar
    case "vocabulary":
      return activities.words
    case "flashcards":
      return /kanji/i.test(item.name) ? activities.kanji : activities.words
    default:
      return Object.hasOwn(activities, item.type)
        ? activities[item.type]
        : { title: "Study session", href: "/study" }
  }
}

type HistorySubject = "flashcards" | "grammar" | "reading" | "clips"

export function historySubjects(items: RecentActivity[] = []): HistorySubject[] {
  const subjects = new Set<HistorySubject>()
  for (const item of items) {
    if (item.type === "clips") subjects.add("clips")
    else if (["flashcards", "words", "vocabulary", "kanji"].includes(item.type)) {
      subjects.add("flashcards")
      if (item.type === "flashcards" && item.description === "Flashcard session") subjects.add("reading")
    } else if (item.type === "quiz" || item.type === "grammar" || item.type === "reading") {
      subjects.add(activityLink(item) === activities.reading ? "reading" : "grammar")
    }
  }
  return [...subjects]
}

export interface HistorySession {
  id: number
  ended_at: string | null
  score: number | null
  total: number
  config: { flashcard_type?: string }
}

export function sessionSummary(subject: HistorySubject, session: HistorySession) {
  const { id, score, total, ended_at, config } = session
  if (
    !isCount(id) ||
    !isCount(total) ||
    (ended_at && (!isCount(score) || score > total || !Number.isFinite(Date.parse(ended_at))))
  ) {
    throw new Error("Invalid session score")
  }
  return {
    id,
    type: subject === "flashcards" ? (config.flashcard_type === "kanji" ? "kanji" : "words") : subject,
    finished: !!ended_at,
    result: !ended_at ? "Started" : total > 0 ? `${score}/${total} correct` : "Finished",
  }
}

export function withResults(items: RecentActivity[], sessions: ReturnType<typeof sessionSummary>[]) {
  const summaries = new Map(sessions.map((session) => [session.id, session]))
  return items.map((item) => {
    const session = [
      "clips",
      "flashcards",
      "quiz",
      "words",
      "vocabulary",
      "kanji",
      "grammar",
      "reading",
    ].includes(item.type)
      ? summaries.get(item.id)
      : undefined
    const status =
      item.description === "Started" || item.description === "Completed" ? item.description : undefined
    return {
      ...item,
      ...activityLink(session ? { ...item, type: session.type } : item),
      result: session?.result ?? status,
    }
  })
}

export function sessionCount(total?: number, completed?: number) {
  if (!total) return
  const sessions = total.toLocaleString("en") + (total === 1 ? " session" : " sessions")
  return completed === undefined
    ? sessions + " started"
    : completed.toLocaleString("en") + " of " + sessions + " finished"
}

interface StudyOptions {
  subscribed: boolean
  due?: number
  counts?: ReviewCounts
  last?: ActivityLink
  level?: number
  lesson?: Pick<IntroLesson, "heading" | "name" | "slug">
  completedIntroduction?: Pick<IntroLesson, "level" | "heading">
  firstVisit: boolean
}

export function nextStudy({
  subscribed,
  due,
  counts,
  last,
  level,
  lesson,
  firstVisit,
  completedIntroduction,
}: StudyOptions): Omit<ActivityLink, "title"> & {
  label: string
  message: string
  mood: "cheer" | "hello" | "think"
} {
  if (!subscribed && completedIntroduction && level === (completedIntroduction.level || 5)) {
    const kana = completedIntroduction.level === 0
    return {
      href: kana ? "/learn/jlpt-n5" : "/study/courses",
      label: kana ? "Try your first words" : "Choose a course",
      message: kana
        ? "You’ve learned five vowel sounds. Listen for them in your first Japanese words."
        : "You finished “" +
          completedIntroduction.heading +
          "”. Practice course words to start building your study history.",
      mood: "cheer",
    }
  }
  if (!subscribed) {
    return {
      href: lesson ? `/learn/${lesson.slug}` : "/learn",
      label: "Try a free lesson",
      message: lesson
        ? `${lesson.name} · ${lesson.heading}. This lesson won’t change your study history.`
        : "Learn your first hiragana with Mochi. This lesson won’t change your study history.",
      mood: "hello",
    }
  }

  const review = reviewPath(due, counts)
  if (review && due) {
    return {
      href: review,
      label: "Review now",
      message:
        due === 1
          ? "One item is ready for review."
          : `${due.toLocaleString("en")} items are ready for review.`,
      mood: "think",
    }
  }

  if (last && last.href !== "/study") {
    return {
      href: last.href,
      sessionType: last.sessionType,
      label: last.sessionType ? `Open ${last.title.toLowerCase()}` : `Practice ${last.title.toLowerCase()}`,
      message: due === 0 ? "You’re all caught up on reviews." : "Try another round of your last activity.",
      mood: due === 0 ? "cheer" : "hello",
    }
  }

  if (firstVisit) {
    return {
      href: "/study/words",
      label: "Study vocabulary",
      message:
        level && level < 5
          ? `Start your JLPT N${level} practice with vocabulary.`
          : "Start with a few Japanese words and their meanings.",
      mood: "hello",
    }
  }

  return {
    href: "/study",
    label: "Start studying",
    message: due === 0 ? "No reviews due. Choose your next activity." : "Choose what you’d like to practice.",
    mood: "hello",
  }
}
