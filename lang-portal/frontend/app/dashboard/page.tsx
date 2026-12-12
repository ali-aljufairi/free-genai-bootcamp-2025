"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { useAuth } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { ActivityFeed } from "@/components/dashboard/activity-feed"
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { StreakCalendar } from "@/components/dashboard/streak-calendar"
import { useQuickStats, useStudyProgress } from "@/hooks/api/useDashboard"
import { useUserProfile } from "@/hooks/api/useGroup"

const JLPT_LABELS: Record<number, string> = { 5: "N5", 4: "N4", 3: "N3", 2: "N2", 1: "N1" }

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <header className="border-b px-6 py-3">
        <h2 className="text-sm font-medium">{title}</h2>
      </header>
      {children}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="px-6 py-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

export default function Dashboard() {
  const { isLoaded, isSignedIn } = useAuth();
  const { data: studyProgress } = useStudyProgress();
  const { data: quickStats } = useQuickStats();
  const { data: userProfile } = useUserProfile();

  // Show loading skeleton while authentication is initializing
  if (!isLoaded) {
    return <DashboardSkeleton />;
  }

  // Safety check: redirect should happen via middleware, but adding extra safety
  if (!isSignedIn) {
    return null;
  }

  const wordsStudied = studyProgress?.total_words_studied || 0;
  const wordsAvailable = studyProgress?.total_available_words || 0;

  // Calculate progress value from study progress
  const progressValue =
    wordsAvailable > 0 ? Math.min(Math.round((wordsStudied / wordsAvailable) * 100), 100) : 0;

  const reviewsDue = quickStats?.items_in_review ?? 0;
  const sessionsCompleted = quickStats?.total_sessions_completed ?? 0;
  const streakDays = quickStats?.study_streak_days ?? 0;
  const jlptLevel = JLPT_LABELS[userProfile?.settings?.current_jlpt_level ?? 5] ?? "N5";

  // Get username from user profile
  const username = userProfile?.user?.display_name
    ? userProfile.user.display_name
    : userProfile?.user?.email
      ? userProfile.user.email.split("@")[0]
      : "Learner";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back, {username}</h1>

      <div className="divide-y rounded-lg border bg-card text-card-foreground">
        <Section title="Study next">
          <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Reviews due now</p>
              <p className="mt-1 text-4xl font-semibold tabular-nums">{reviewsDue}</p>
            </div>
            <Button asChild className="sm:w-auto">
              <Link href="/study">Continue learning</Link>
            </Button>
          </div>
        </Section>

        <Section title="Progress">
          <div className="px-6 py-5">
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="text-muted-foreground">Words studied</span>
              {wordsAvailable > 0 && (
                <span className="tabular-nums">
                  {wordsStudied} of {wordsAvailable}
                </span>
              )}
            </div>
            <div
              role="progressbar"
              aria-label="Words studied"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressValue}
              className="mt-3 h-1.5 w-full overflow-hidden rounded-sm bg-muted"
            >
              <div
                className="h-full rounded-sm bg-primary transition-[width] duration-500 ease-out"
                style={{ width: `${progressValue}%` }}
              />
            </div>
          </div>
          <dl className="grid grid-cols-3 divide-x border-t">
            <Stat label="Sessions completed" value={quickStats ? sessionsCompleted : "—"} />
            <Stat label="Day streak" value={quickStats ? streakDays : "—"} />
            <Stat label="JLPT level" value={jlptLevel} />
          </dl>
        </Section>

        <div className="grid md:grid-cols-2 md:divide-x">
          <Section title="Last 4 weeks">
            <div className="px-6 py-5">
              <StreakCalendar />
            </div>
          </Section>

          <Section title="Recent activity">
            <div className="max-h-80 overflow-y-auto">
              <ActivityFeed />
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}
