"use client"

import { useUser } from "@clerk/nextjs"
import { LearnerMochi, useMochi } from "@/components/coach/mochi-rewards"
import Link from "next/link"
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
  useActivityDates,
  useQuickStats,
  useRecentActivities,
  useSessionScores,
  useStudyProgress,
} from "@/hooks/api/useDashboard"
import { useAccountProfile, useUserSettings } from "@/hooks/api/useUserSettings"
import { useLastIntroduction } from "@/components/learn/completion"
import { lessons } from "@/lib/intro-lessons"
import { ActivityFeed } from "./activity-feed"
import { dailyReviewGoal, nextStudy, reviewPath } from "./dashboard-data"
import { DashboardSkeleton } from "./dashboard-skeleton"
import { StatsCards } from "./stats-cards"
import { StudyAction } from "./study-action"
import styles from "./dashboard.module.css"

const activityLimit = 20

export function Dashboard() {
  const { isLoaded, user } = useUser()
  if (!isLoaded) return <DashboardSkeleton />
  if (!user) return null

  return <Overview key={user.id} name={user.firstName || user.username} />
}

function Overview({ name }: { name: string | null }) {
  const { hasActiveSubscription } = useSubscription()
  const { query: rewards, customize } = useMochi()
  const profile = useAccountProfile()
  const settings = useUserSettings()
  const stats = useQuickStats()
  const progress = useStudyProgress()
  const activity = useRecentActivities(activityLimit)
  const scores = useSessionScores(activity.data?.items, activityLimit)
  const calendar = useActivityDates()

  const unavailable = [
    { label: "profile", query: profile },
    { label: "study goals", query: settings },
    { label: "review count and streak", query: stats },
    { label: "word count", query: progress },
    { label: "recent activity", query: activity },
    { label: "calendar", query: calendar },
    ...scores.queries,
  ].filter(({ query }) => query.isError || query.isPaused)

  const savedName = profile.data?.user?.display_name?.trim()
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
  const last = scores.items?.[0]
  const firstVisit =
    sessions === 0 &&
    words === 0 &&
    due === 0 &&
    activity.data?.items.length === 0 &&
    calendar.data?.dates.length === 0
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
          <p>{stats.isLoading ? "Checking your reviews…" : action.message}</p>
          <div className={styles.actions}>
            <StudyAction target={action} className={styles.cta}>
              {action.label} <ArrowRight aria-hidden="true" />
            </StudyAction>
            {action.href !== "/study" && (
              <Link className={styles.secondary} href="/study">
                All activities
              </Link>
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
          <Link className={styles.row} href="/onboarding">
            <SlidersHorizontal aria-hidden="true" />
            <span>
              <strong>{level ? `JLPT N${level}` : "Learning preferences"}</strong>
              <span>{dailyReviewGoal(target, reviews?.reviews_completed_today)}</span>
            </span>
            <span className={styles.rowLink}>
              Edit <ArrowRight aria-hidden="true" />
            </span>
          </Link>
          <Link className={styles.row} href="/dashboard/learning">
            <ChartNoAxesColumn aria-hidden="true" />
            <span>
              <strong>Learning history</strong>
              <span>Practice results and AI tutor preferences</span>
            </span>
            <span className={styles.rowLink}>
              View <ArrowRight aria-hidden="true" />
            </span>
          </Link>
          <Link className={styles.row} href={hasActiveSubscription ? "/study/words" : "/study/courses"}>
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
          </Link>
          {hasActiveSubscription && review ? (
            <Link className={styles.row} href={review}>
              <Repeat2 aria-hidden="true" />
              <span>
                <strong>Spaced review</strong>
                <span>{due === 1 ? "One item due" : `${due?.toLocaleString("en")} items due`}</span>
              </span>
              <span className={styles.rowLink}>
                Review <ArrowRight aria-hidden="true" />
              </span>
            </Link>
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
          items={scores.items}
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
