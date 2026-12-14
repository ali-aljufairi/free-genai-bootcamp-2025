import { newStudySessionPath } from "./study-session-path"

export const coachPages = {
  dashboard: ["Today", "/dashboard"],
  history: ["Learning history", "/dashboard/learning"],
  clips: ["Clips", "/study/clips"],
  study: ["Study activities", "/study"],
  words: ["Vocabulary practice", "/study/words"],
  kanji: ["Kanji practice", "/study/kanji"],
  grammar: ["Grammar practice", "/study/grammar"],
  reading: ["Reading practice", "/study/reading"],
  builder: ["Word Builder", "/study/word-builder"],
  flashcards: ["Flashcards", "/study/flashcards"],
  courses: ["Courses", "/study/courses"],
  review: ["Spaced review", "/srs-review"],
  reviewWords: ["Vocabulary review", "/srs-review/vocabulary"],
  reviewKanji: ["Kanji review", "/srs-review/kanji"],
  reviewGrammar: ["Grammar review", "/srs-review/grammar"],
  reviewReading: ["Reading review", "/srs-review/reading"],
  vocabulary: ["Vocabulary library", "/vocabulary"],
  reference: ["Grammar library", "/grammar"],
  groups: ["Saved groups", "/groups"],
  lessons: ["Free lessons", "/learn"],
  hiragana: ["First five hiragana", "/learn/hiragana"],
  n5: ["JLPT N5 lesson", "/learn/jlpt-n5"],
  n4: ["JLPT N4 lesson", "/learn/jlpt-n4"],
  n3: ["JLPT N3 lesson", "/learn/jlpt-n3"],
  n2: ["JLPT N2 lesson", "/learn/jlpt-n2"],
  n1: ["JLPT N1 lesson", "/learn/jlpt-n1"],
  onboarding: ["Learning goals", "/onboarding"],
  settings: ["Settings", "/settings"],
  account: ["Account settings", "/settings/account"],
  learning: ["Learning preferences", "/settings/learning"],
  practice: ["Practice settings", "/settings/practice"],
  billing: ["Billing", "/settings/billing"],
  pricing: ["Plans and pricing", "/pricing"],
  privacy: ["Privacy policy", "/privacy"],
  terms: ["Terms of service", "/terms"],
  business: ["Business information", "/business-info"],
  home: ["Sorami home", "/"],
  tutor: ["Chat tutor", "/study/chat"],
  writing: ["Handwriting", "/study/drawing"],
  speech: ["Speak and describe", "/study/speech"],
  conversation: ["Conversation", "/study/companion-study"],
  planner: ["Study planner", "/study/agent"],
  quiz: ["Generated quiz", "/study/quiz"],
} as const

export type CoachPage = keyof typeof coachPages
export const coachPageNames = Object.keys(coachPages) as CoachPage[]
export const coachActivities = [
  "words",
  "kanji",
  "grammar",
  "reading",
  "builder",
  "tutor",
  "writing",
  "speech",
  "conversation",
  "planner",
] as const
export type CoachActivity = (typeof coachActivities)[number]
export type CoachContext = {
  learningSummary?: true
  page: CoachPage
  topic?: string
  navigation?: "dock" | "sidebar" | "rail"
  pinned?: CoachActivity[]
  recent?: CoachActivity[]
}
export type CoachMessage = { role: "user" | "assistant"; content: string }
export type CoachLink = { label: string; href: string }
export type CoachEvent =
  | { type: "status"; text: string }
  | { type: "delta"; text: string }
  | { type: "done"; links: CoachLink[] }
  | { type: "error"; text: string }

export function coachPageLabel(page: CoachPage) {
  return coachPages[page][0]
}

export function coachPage(pathname: string): CoachPage {
  const [path] = pathname.split(/[?#]/)
  const parts = path.split("/").filter(Boolean)
  while (parts.length) {
    const candidate = "/" + parts.join("/")
    const match = coachPageNames.find((page) => coachPages[page][1] === candidate)
    if (match) return match
    parts.pop()
  }
  return "home"
}

export function activityPages(types: string[]): CoachActivity[] {
  return types.flatMap((type) => coachActivities.filter((page) => coachPages[page][1] === "/study/" + type))
}

const sessions = new Set<CoachPage>(["tutor", "writing", "speech", "conversation", "planner", "quiz"])

export function coachDestination(page: CoachPage): CoachLink {
  const [label, base] = coachPages[page]
  const href = sessions.has(page) ? newStudySessionPath(base.slice("/study/".length)) : base
  return { label, href }
}

export function isCoachLink(link: CoachLink) {
  if (typeof link?.label !== "string" || typeof link.href !== "string") return false
  const [path, ...query] = link.href.split("?")
  const page = coachPage(path)
  const base = coachPages[page][1]
  if (query.length) {
    return (
      (page === "vocabulary" || page === "reference") &&
      base === path &&
      query.length === 1 &&
      /^q=(?:[a-zA-Z0-9'().!~_*-]|%[0-9a-fA-F]{2})+$/.test(query[0])
    )
  }
  if (sessions.has(page)) {
    const prefix = page === "conversation" ? "companion" : base.split("/")[2]
    const start = base + "/" + prefix + "-"
    return (
      path.startsWith(start) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(path.slice(start.length))
    )
  }
  return base === path
}
