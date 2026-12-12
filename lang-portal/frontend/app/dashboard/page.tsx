"use client"

import { useAuth } from "@clerk/nextjs"
import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { ActivityFeed } from "@/components/dashboard/activity-feed"
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { VocabularyProgress } from "@/components/dashboard/progress-circle"
import { StatsCards } from "@/components/dashboard/stats-cards"
import { StreakCalendar } from "@/components/dashboard/streak-calendar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useUserProfile } from "@/hooks/api/useGroup"

export default function Dashboard() {
  const { isLoaded, isSignedIn } = useAuth()
  const profile = useUserProfile()

  if (!isLoaded) return <DashboardSkeleton />
  if (!isSignedIn) return null

  const name = profile.data?.user?.display_name?.trim()
  const level = profile.data?.settings?.current_jlpt_level

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-display text-4xl font-medium tracking-tight wrap-anywhere sm:text-5xl">
            {name ? `Welcome back, ${name}` : "Your study journal"}
          </h1>
          <span lang="ja" className="text-base tracking-widest text-sea">学習記録</span>
        </div>
        <Button asChild size="lg" className="w-full rounded-full sm:w-auto">
          <Link href="/study">
            Start studying <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </header>

      <Card className="glass-card divide-y overflow-hidden rounded-2xl">
        <StatsCards level={level} loadingLevel={profile.isLoading} />
        <div className="grid divide-y lg:grid-cols-[1.15fr_1fr] lg:divide-x lg:divide-y-0">
          <ActivityFeed />
          <StreakCalendar />
        </div>
        <VocabularyProgress />
      </Card>
    </div>
  )
}
