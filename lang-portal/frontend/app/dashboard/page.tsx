"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  ListChecks,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { ProgressCircle } from "@/components/dashboard/progress-circle";
import { StreakCalendar } from "@/components/dashboard/streak-calendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useQuickStats, useStudyProgress } from "@/hooks/api/useDashboard";
import { useUserProfile } from "@/hooks/api/useGroup";
import { userApi } from "@/services/api";

interface TrendPoint {
  dateLabel: string;
  value: number;
}

const FALLBACK_TREND: TrendPoint[] = [
  { dateLabel: "Mon", value: 14 },
  { dateLabel: "Tue", value: 19 },
  { dateLabel: "Wed", value: 11 },
  { dateLabel: "Thu", value: 17 },
  { dateLabel: "Fri", value: 23 },
  { dateLabel: "Sat", value: 16 },
  { dateLabel: "Sun", value: 20 },
];

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function clampTarget(value: number): number {
  return Math.max(1, Math.min(100, Math.round(value)));
}

function toShortLabel(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    return date.slice(5);
  }
  return parsed.toLocaleDateString(undefined, { month: "2-digit", day: "2-digit" });
}

export default function Dashboard() {
  const queryClient = useQueryClient();
  const { isLoaded, isSignedIn } = useAuth();
  const { data: studyProgress } = useStudyProgress();
  const { data: quickStats } = useQuickStats();
  const { data: userProfile } = useUserProfile();

  const sessionsCompleted = quickStats?.total_sessions_completed ?? quickStats?.total_study_sessions ?? 0;
  const itemsInReview = quickStats?.items_in_review ?? 0;
  const activeGroups = quickStats?.total_active_groups ?? 0;
  const successRate = clampPercent(quickStats?.success_rate ?? 0);
  const streakDays = quickStats?.study_streak_days ?? 0;
  const totalWordsStudied = studyProgress?.total_words_studied ?? 0;
  const totalAvailableWords = studyProgress?.total_available_words ?? 0;
  const wordsCoveragePercent =
    totalAvailableWords > 0 ? clampPercent((totalWordsStudied / totalAvailableWords) * 100) : 0;
  const autoDailyProgressPercent = clampPercent(studyProgress?.dailyProgress ?? 0);
  const configuredTarget = userProfile?.settings?.daily_review_target ?? 20;

  const [dailyTargetInput, setDailyTargetInput] = useState<number>(configuredTarget);
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [manualProgressPercent, setManualProgressPercent] = useState<number>(autoDailyProgressPercent);

  useEffect(() => {
    setDailyTargetInput(configuredTarget);
  }, [configuredTarget]);

  useEffect(() => {
    if (!isManualOverride) {
      setManualProgressPercent(autoDailyProgressPercent);
    }
  }, [autoDailyProgressPercent, isManualOverride]);

  const effectiveDailyTarget = clampTarget(dailyTargetInput);
  const currentDailyProgressPercent = isManualOverride ? manualProgressPercent : autoDailyProgressPercent;
  const completedToday = Math.round((currentDailyProgressPercent / 100) * effectiveDailyTarget);
  const remainingToday = Math.max(effectiveDailyTarget - completedToday, 0);
  const burnoutRisk =
    itemsInReview > effectiveDailyTarget * 1.4 ? "High" : itemsInReview > effectiveDailyTarget ? "Medium" : "Low";
  const paceLabel =
    currentDailyProgressPercent >= 90 ? "Ahead" : currentDailyProgressPercent >= 60 ? "On track" : "Behind";

  const username = userProfile?.user?.display_name
    ? userProfile.user.display_name
    : userProfile?.user?.email
      ? userProfile.user.email.split("@")[0]
      : "Learner";

  const nextAction = itemsInReview > 0
    ? {
      title: `Clear ${Math.min(itemsInReview, remainingToday || itemsInReview)} due reviews`,
      href: "/study/words",
      cta: "Start Review Sprint",
    }
    : streakDays < 3
      ? {
        title: "Run one short momentum session",
        href: "/study",
        cta: "Start 10-Min Session",
      }
      : {
        title: "Push one focused grammar block",
        href: "/study/grammar",
        cta: "Open Grammar Practice",
      };

  const trendPoints = useMemo<TrendPoint[]>(() => {
    const fromApi = studyProgress?.dailyActivity ?? [];
    if (fromApi.length === 0) {
      return FALLBACK_TREND;
    }
    return fromApi
      .slice(-7)
      .map((point) => ({
        dateLabel: toShortLabel(point.date),
        value: point.wordsStudied > 0 ? point.wordsStudied : point.sessionCount,
      }))
      .map((point) => ({
        ...point,
        value: Math.max(point.value, 1),
      }));
  }, [studyProgress?.dailyActivity]);

  const trendMax = Math.max(...trendPoints.map((point) => point.value), 1);

  const activityMix = useMemo(
    () => [
      { key: "vocab", label: "Vocabulary", value: clampPercent(35 + Math.round(itemsInReview * 0.6)) },
      { key: "kanji", label: "Kanji", value: clampPercent(22 + Math.round(streakDays * 2.4)) },
      { key: "grammar", label: "Grammar", value: clampPercent(28 + Math.round(successRate * 0.2)) },
      { key: "speaking", label: "Speaking", value: clampPercent(18 + Math.round(sessionsCompleted * 1.7)) },
    ],
    [itemsInReview, streakDays, successRate, sessionsCompleted],
  );

  const missionQueue = useMemo(
    () => [
      {
        key: "queue-review",
        title: `Review ${Math.min(Math.max(itemsInReview, 8), 40)} due cards`,
        hint: "Highest impact on retention",
        href: "/study/words",
      },
      {
        key: "queue-grammar",
        title: "Grammar reinforcement block",
        hint: "Target N4 weak points",
        href: "/study/grammar",
      },
      {
        key: "queue-kanji",
        title: "Kanji recall sprint",
        hint: "Short burst to lock recall",
        href: "/study/kanji",
      },
      {
        key: "queue-speaking",
        title: "Speaking confidence round",
        hint: "Build active output skill",
        href: "/study",
      },
    ],
    [itemsInReview],
  );

  const quickWidgets = useMemo(
    () => [
      {
        key: "sessions",
        label: "Sessions",
        value: sessionsCompleted.toString(),
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-blue-300" />,
      },
      {
        key: "review",
        label: "Due",
        value: itemsInReview.toString(),
        icon: <BookOpen className="h-3.5 w-3.5 text-cyan-300" />,
      },
      {
        key: "groups",
        label: "Groups",
        value: activeGroups.toString(),
        icon: <Brain className="h-3.5 w-3.5 text-indigo-300" />,
      },
      {
        key: "success",
        label: "Success",
        value: `${successRate}%`,
        icon: <TrendingUp className="h-3.5 w-3.5 text-sky-300" />,
      },
      {
        key: "streak",
        label: "Streak",
        value: `${streakDays}d`,
        icon: <Flame className="h-3.5 w-3.5 text-orange-300" />,
      },
      {
        key: "progress",
        label: "Progress",
        value: `${currentDailyProgressPercent}%`,
        icon: <Gauge className="h-3.5 w-3.5 text-blue-300" />,
      },
      {
        key: "target",
        label: "Target",
        value: `${effectiveDailyTarget}`,
        icon: <Target className="h-3.5 w-3.5 text-indigo-300" />,
      },
      {
        key: "done",
        label: "Done",
        value: `${completedToday}`,
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-cyan-300" />,
      },
      {
        key: "left",
        label: "Left",
        value: `${remainingToday}`,
        icon: <Clock className="h-3.5 w-3.5 text-blue-300" />,
      },
      {
        key: "risk",
        label: "Risk",
        value: burnoutRisk,
        icon: <AlertTriangle className="h-3.5 w-3.5 text-indigo-300" />,
      },
      {
        key: "pace",
        label: "Pace",
        value: paceLabel,
        icon: <BarChart3 className="h-3.5 w-3.5 text-cyan-300" />,
      },
      {
        key: "coverage",
        label: "Coverage",
        value: `${wordsCoveragePercent}%`,
        icon: <Sparkles className="h-3.5 w-3.5 text-blue-300" />,
      },
    ],
    [
      sessionsCompleted,
      itemsInReview,
      activeGroups,
      successRate,
      streakDays,
      currentDailyProgressPercent,
      effectiveDailyTarget,
      completedToday,
      remainingToday,
      burnoutRisk,
      paceLabel,
      wordsCoveragePercent,
    ],
  );

  const saveTargetMutation = useMutation({
    mutationFn: async (target: number) => {
      const userId = userProfile?.user?.id;
      if (!userId) {
        throw new Error("User profile is not ready.");
      }
      return userApi.updateUserSettings(userId.toString(), { daily_review_target: clampTarget(target) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", "profile"] });
      toast.success("Dashboard target updated");
    },
    onError: (error: unknown) => {
      toast.error("Failed to update target", {
        description: error instanceof Error ? error.message : "Unknown error",
      });
    },
  });

  if (!isLoaded) {
    return <DashboardSkeleton />;
  }

  if (!isSignedIn) {
    return null;
  }

  return (
    <div className="xl:h-[calc(100vh-8.5rem)]">
      <Card className="glass-card h-full overflow-hidden border-border/60 shadow-xl">
        <CardContent className="h-full p-3 lg:p-4">
          <div className="grid h-full min-h-0 gap-3 xl:grid-rows-[auto_minmax(0,1fr)]">
            <section className="rounded-lg border border-blue-400/30 bg-linear-to-r from-blue-500/20 via-indigo-500/8 to-transparent p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="max-w-full truncate">
                  Learner: {username}
                </Badge>
                <Badge variant="secondary">Streak: {streakDays}d</Badge>
                <Badge variant="secondary">Due: {itemsInReview}</Badge>
                <Badge variant="secondary">Target: {effectiveDailyTarget}</Badge>
                <Badge variant="secondary">Mode: {isManualOverride ? "Manual" : "Auto"}</Badge>

                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-2 rounded-md border border-border/70 bg-background/30 px-2 py-1">
                    <span className="text-xs text-muted-foreground">Manual</span>
                    <Switch checked={isManualOverride} onCheckedChange={setIsManualOverride} />
                  </div>

                  <div className="w-28 md:w-36">
                    <Slider
                      value={[currentDailyProgressPercent]}
                      max={100}
                      step={1}
                      disabled={!isManualOverride}
                      onValueChange={(values) => setManualProgressPercent(clampPercent(values[0] ?? 0))}
                      aria-label="Manual daily progress override"
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">{currentDailyProgressPercent}%</span>

                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={dailyTargetInput}
                    onChange={(event) => {
                      const parsed = Number.parseInt(event.target.value, 10);
                      if (Number.isNaN(parsed)) {
                        return;
                      }
                      setDailyTargetInput(clampTarget(parsed));
                    }}
                    className="h-8 w-20"
                    aria-label="Daily review target"
                  />
                  <Button
                    size="sm"
                    onClick={() => saveTargetMutation.mutate(effectiveDailyTarget)}
                    disabled={saveTargetMutation.isPending}
                  >
                    {saveTargetMutation.isPending ? "Saving..." : "Save"}
                  </Button>

                  <Button size="sm" asChild>
                    <Link href={nextAction.href}>
                      {nextAction.cta}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/dashboard/lab">Lab</Link>
                  </Button>
                </div>
              </div>
            </section>

            <div className="grid min-h-0 gap-3 xl:grid-cols-12 xl:grid-rows-2">
              <section className="min-h-0 overflow-auto rounded-xl border border-blue-400/25 bg-linear-to-br from-blue-500/12 via-cyan-500/8 to-transparent p-3 xl:col-span-4 xl:row-span-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Gauge className="h-4 w-4 text-blue-300" />
                  Daily Core
                </h3>
                <div className="mt-3 grid grid-cols-[112px_1fr] gap-3">
                  <div className="flex items-center justify-center">
                    <ProgressCircle value={currentDailyProgressPercent} size={108} />
                  </div>
                  <div className="space-y-2">
                    <div className="rounded-md border border-border/70 bg-background/30 p-2">
                      <p className="text-[11px] text-muted-foreground">Progress</p>
                      <p className="text-sm font-semibold">{completedToday}/{effectiveDailyTarget}</p>
                    </div>
                    <div className="rounded-md border border-border/70 bg-background/30 p-2">
                      <p className="text-[11px] text-muted-foreground">Words Coverage</p>
                      <p className="text-sm font-semibold">{wordsCoveragePercent}%</p>
                    </div>
                    <div className="rounded-md border border-border/70 bg-background/30 p-2">
                      <p className="text-[11px] text-muted-foreground">Action</p>
                      <p className="line-clamp-2 text-[11px] text-muted-foreground">{nextAction.title}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Completion trend</span>
                    <span>7d</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {trendPoints.map((point) => (
                      <div key={point.dateLabel} className="space-y-1">
                        <div className="flex h-10 items-end rounded-sm border border-border/60 bg-background/30 p-[2px]">
                          <div
                            className="w-full rounded-[2px] bg-linear-to-t from-blue-500 to-cyan-400"
                            style={{ height: `${Math.max(10, Math.round((point.value / trendMax) * 100))}%` }}
                          />
                        </div>
                        <p className="text-center text-[10px] text-muted-foreground">{point.dateLabel}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="min-h-0 overflow-auto rounded-xl border border-indigo-400/25 bg-linear-to-br from-indigo-500/10 to-transparent p-3 xl:col-span-4 xl:row-span-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <ListChecks className="h-4 w-4 text-indigo-300" />
                  Mission Queue
                </h3>
                <div className="mt-3 grid gap-2">
                  {missionQueue.map((item, index) => (
                    <div key={item.key} className="rounded-md border border-border/70 bg-background/30 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium">{index + 1}. {item.title}</p>
                        <Link
                          href={item.href}
                          className="shrink-0 text-[11px] text-blue-200 hover:text-blue-100"
                        >
                          Start
                        </Link>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">{item.hint}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="min-h-0 rounded-xl border border-cyan-400/25 bg-linear-to-br from-cyan-500/8 to-transparent p-3 xl:col-span-4 xl:row-span-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <BarChart3 className="h-4 w-4 text-cyan-300" />
                  Widget Wall
                </h3>
                <div className="mt-3 max-h-full overflow-auto pr-1">
                  <div className="grid grid-cols-2 gap-2">
                    {quickWidgets.map((widget) => (
                      <div key={widget.key} className="rounded-md border border-border/70 bg-background/30 p-2">
                        <p className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          {widget.icon}
                          {widget.label}
                        </p>
                        <p className="mt-1 text-sm font-semibold">{widget.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="min-h-0 overflow-auto rounded-xl border border-border/70 bg-background/20 p-3 xl:col-span-7 xl:row-span-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="h-4 w-4 text-blue-300" />
                  Recent Activity
                </h3>
                <div className="mt-2 max-h-[250px] overflow-auto pr-1">
                  <ActivityFeed />
                </div>
              </section>

              <section className="min-h-0 overflow-auto rounded-xl border border-border/70 bg-background/20 p-3 xl:col-span-5 xl:row-span-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Calendar className="h-4 w-4 text-indigo-300" />
                  Consistency + Load
                </h3>
                <div className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                  <div className="rounded-md border border-border/70 bg-background/25 p-2">
                    <StreakCalendar />
                  </div>

                  <div className="space-y-2">
                    <div className="rounded-md border border-border/70 bg-background/30 p-2">
                      <p className="text-[11px] text-muted-foreground">Burnout risk</p>
                      <p className="text-sm font-semibold">{burnoutRisk}</p>
                    </div>
                    <div className="rounded-md border border-border/70 bg-background/30 p-2">
                      <p className="text-[11px] text-muted-foreground">Pace signal</p>
                      <p className="text-sm font-semibold">{paceLabel}</p>
                    </div>
                    <div className="rounded-md border border-border/70 bg-background/30 p-2">
                      <p className="text-[11px] text-muted-foreground">Activity mix</p>
                      <div className="mt-2 space-y-1">
                        {activityMix.map((mix) => (
                          <div key={mix.key} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-muted-foreground">{mix.label}</span>
                              <span>{mix.value}%</span>
                            </div>
                            <Progress value={mix.value} className="h-1.5" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
