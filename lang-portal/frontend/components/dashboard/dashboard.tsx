"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAuth, useUser } from "@clerk/nextjs"
import { LearnerMochi, useMochi } from "@/components/coach/mochi-rewards"
import { StudyLink } from "@/components/study-session/study-link"
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  RefreshCw,
  Repeat2,
  Shirt,
  SlidersHorizontal,
} from "lucide-react"
import { useSubscription } from "@/components/subscription/subscription-gate"
import {
  useLearningHistoryQuery,
  useActivityDates,
  useQuickStats,
  useRecentActivities,
  useStudyProgress,
} from "@/hooks/api/useDashboard"
import { useDashboardName, useUserSettings } from "@/hooks/api/useUserSettings"
import { activityLimit } from "@/lib/learner-start"
import { useLastIntroduction } from "@/components/learn/completion"
import { lessons } from "@/lib/intro-lessons"
import { DailyProgress } from "./daily-progress"
import { ActivityFeed } from "./activity-feed"
import {
  activityResult,
  dailyReviewGoal,
  isCount,
  nextStudy,
  relativeReviewDay,
  reviewPath,
} from "./dashboard-data"
import { DashboardSkeleton } from "./dashboard-skeleton"
import { StatsCards } from "./stats-cards"
import { StudyAction } from "./study-action"
import styles from "./dashboard.module.css"

export function Dashboard() {
  const { isLoaded, userId, isSignedIn } = useAuth()
  const { user } = useUser()
  if (!isLoaded) return <DashboardSkeleton />
  if (!isSignedIn || !userId) return null

  return <Overview key={userId} name={user?.id === userId ? user.firstName || user.username : null} />
}

function Overview({ name }: { name: string | null }) {
  const cache = useQueryClient()
  const history = useLearningHistoryQuery()
  const { hasActiveSubscription } = useSubscription()
  const { query: rewards, customize } = useMochi()
  const profile = useDashboardName()
  const settings = useUserSettings()
  const stats = useQuickStats()
  const progress = useStudyProgress()
  const activity = useRecentActivities(activityLimit)
  const items = activity.data?.items.map(activityResult)
  const calendar = useActivityDates(stats)

  const unavailable = [
    { label: "profile", query: profile },
    { label: "study goals", query: settings },
    { label: "review count and streak", query: stats },
    { label: "word count", query: progress },
    { label: "recent activity", query: activity },
    { label: "calendar", query: calendar },
  ].filter(({ query }) => query.isError || query.isPaused)

  const savedName = profile.data?.trim()
  const displayName = savedName && savedName !== "User" ? savedName : name
  const words = progress.data?.total_words_studied
  const available = progress.data?.total_available_words
  const reviews = stats.isError || stats.isPaused ? undefined : stats.data
  const due = reviews?.items_in_review
  const counts = stats.data?.review_counts
  const review = reviewPath(due, counts)
  const sessions = stats.data?.total_study_sessions
  const level = settings.data?.current_jlpt_level
  const target = settings.data?.daily_review_target
  const recorded = reviews?.reviews_completed_today
  const count = reviews?.daily_review_progress
  const day = reviews?.calendar?.today
  const last = items?.[0]
  const firstVisit =
    words === 0 &&
    due === 0 &&
    (reviews?.total_sessions_completed ??
      items?.filter(({ description }) => description === "Completed").length) === 0 &&
    calendar.data?.dates.length === 0
  const nextReviewDay = due === 0 && relativeReviewDay(reviews?.next_due_at, settings.data?.timezone)
  const upcoming = reviews?.items_due_within_24_hours
  const reviewMessage = nextReviewDay
    ? `Next review: ${nextReviewDay}${isCount(upcoming) && upcoming > 0 ? ` · ${upcoming.toLocaleString("en")} ${upcoming === 1 ? "item" : "items"} due within 24 hours` : ""}`
    : undefined
  const introduction = useLastIntroduction()
  const action = nextStudy({
    completedIntroduction: introduction,
    subscribed: hasActiveSubscription,
    due,
    counts,
    firstVisit,
    level,
    last,
    lesson: level && level < 5 ? lessons.find((lesson) => lesson.level === level) : undefined,
  })

  return (
    <div className={styles.dashboard}>
      <section className={styles.hero} aria-labelledby="greeting">
        <div className={styles.copy}>
          <h1 id="greeting">
            {firstVisit ? "Welcome" : "Hello"}
            {displayName ? (
              <>
                , <em>{displayName}!</em>
              </>
            ) : (
              "!"
            )}
          </h1>
          <p>
            {firstVisit
              ? "Reviews start after you study. Words you practise come back for review."
              : stats.isLoading
                ? "Checking your reviews…"
                : (reviewMessage ?? action.message)}
          </p>
          <div className={styles.actions}>
            <StudyAction target={action} className={styles.cta}>
              {action.label} <ArrowRight aria-hidden="true" />
            </StudyAction>
            {action.href !== "/study" && (
              <StudyLink className={styles.secondary} href="/study">
                All activities
              </StudyLink>
            )}
          </div>
        </div>
        <LearnerMochi
          className={styles.mochi}
          pose={action.mood}
          width={640}
          height={569}
          alt="Mochi, the cloud kitten"
        />
      </section>

      {unavailable.length > 0 && (
        <div className={styles.notice} role="status">
          <span>
            {unavailable.some(({ query }) => query.isPaused)
              ? "You’re offline. Your progress will refresh when you reconnect."
              : `Couldn’t refresh your ${new Intl.ListFormat("en").format(unavailable.map(({ label }) => label))}.`}
          </span>
          <button
            type="button"
            disabled={unavailable.some(({ query }) => query.isFetching)}
            onClick={() => unavailable.forEach(({ query }) => void query.refetch())}
          >
            <RefreshCw size={16} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      <StatsCards streak={stats.data?.study_streak_days} due={due} words={words} />
      <div className={styles.sections}>
        <section className={styles.plan} aria-labelledby="study-plan">
          <h2 id="study-plan">Your study plan</h2>
          <div className={styles.row}>
            <SlidersHorizontal aria-hidden="true" />
            <span>
              <strong>
                {target ? "Daily review goal" : "Learning preferences"}
                {level ? (
                  <>
                    {" · "}
                    <span>{`JLPT N${level}`}</span>
                  </>
                ) : null}
              </strong>
              <span className="block">
                {dailyReviewGoal(target, count ?? recorded)}
                {count !== undefined && count !== recorded && " · Adjusted"}
              </span>
              {day && isCount(recorded) && isCount(count) && (
                <DailyProgress key={day + "/" + recorded} day={day} recorded={recorded} count={count} />
              )}
            </span>
            <StudyLink className={styles.rowLink} href="/onboarding" aria-label="Edit daily review goal">
              Edit <ArrowRight aria-hidden="true" />
            </StudyLink>
          </div>
          <StudyLink
            eager
            className={styles.row}
            href="/dashboard/learning"
            onIntent={() => void cache.prefetchQuery(history)}
          >
            <ChartNoAxesColumn aria-hidden="true" />
            <span>
              <strong>Learning history</strong>
              <span>Practice results and AI tutor preferences</span>
            </span>
            <span className={styles.rowLink}>
              View <ArrowRight aria-hidden="true" />
            </span>
          </StudyLink>
          <StudyLink className={styles.row} href={hasActiveSubscription ? "/study/words" : "/study/courses"}>
            <BookOpen aria-hidden="true" />
            <span>
              <strong>{hasActiveSubscription ? "Vocabulary" : "Course vocabulary"}</strong>
              {available && words !== undefined ? (
                <>
                  <span>
                    {words.toLocaleString("en")} of {available.toLocaleString("en")} words studied
                  </span>
                  <progress value={words} max={available} aria-label="Lifetime vocabulary coverage" />
                </>
              ) : (
                <span>Practice Japanese words</span>
              )}
            </span>
            <span className={styles.rowLink}>
              Study <ArrowRight aria-hidden="true" />
            </span>
          </StudyLink>
          {hasActiveSubscription && review ? (
            <StudyLink className={styles.row} href={review}>
              <Repeat2 aria-hidden="true" />
              <span>
                <strong>Spaced review</strong>
                <span>{due === 1 ? "One item due" : `${due?.toLocaleString("en")} items due`}</span>
              </span>
              <span className={styles.rowLink}>
                Review <ArrowRight aria-hidden="true" />
              </span>
            </StudyLink>
          ) : (
            <div className={styles.row}>
              <Repeat2 aria-hidden="true" />
              <span>
                <strong>Spaced review</strong>
                <span>
                  {!hasActiveSubscription
                    ? "Reviewing saved items requires a paid plan."
                    : due === 0
                      ? "Nothing due right now"
                      : stats.isLoading
                        ? "Checking your reviews…"
                        : "Review count unavailable."}
                </span>
              </span>
            </div>
          )}
          <button type="button" className={styles.row} aria-label="Open Mochi wardrobe" onClick={customize}>
            <Shirt aria-hidden="true" />
            <span>
              <strong>Mochi’s wardrobe</strong>
              <span>
                {rewards.data
                  ? rewards.data.points.toLocaleString("en") +
                    (rewards.data.points === 1 ? " point" : " points")
                  : "Your rewards"}
              </span>
            </span>
            <span className={styles.rowLink}>
              Customize <ArrowRight aria-hidden="true" />
            </span>
          </button>
        </section>
        <ActivityFeed
          items={items}
          loading={activity.isLoading}
          calendar={calendar}
          sessions={sessions}
          completed={stats.data?.total_sessions_completed}
          subscribed={hasActiveSubscription}
        />
      </div>
    </div>
  )
}
