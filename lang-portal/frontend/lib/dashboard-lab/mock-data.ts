export interface DashboardMetricSnapshot {
  id: "reviews" | "minutes" | "sessions";
  label: string;
  actual: number;
  target: number;
  unit: string;
}

export interface DashboardSkillSnapshot {
  id: string;
  label: string;
  progress: number;
  delta: number;
  recommendation: string;
  jlpt: "N5" | "N4" | "N3" | "N2" | "N1";
}

export interface DashboardTimelineSnapshot {
  id: string;
  time: string;
  title: string;
  detail: string;
  state: "done" | "planned";
  impact: "low" | "medium" | "high";
}

export interface DashboardTaskSnapshot {
  id: string;
  activityKey: string;
  title: string;
  description: string;
  targetMode: "items" | "sessions";
  targetValue: number;
  currentValue: number;
  completed: boolean;
  startPath: string;
}

export interface DashboardNextActionSnapshot {
  activityKey: string;
  title: string;
  startPath: string;
}

export interface DashboardTrendPoint {
  date: string;
  completionPercent: number;
}

export interface DashboardActivityMixPoint {
  activityKey: string;
  title: string;
  value: number;
}

export interface DashboardBurnoutRisk {
  level: "low" | "medium" | "high";
  reason: string;
}

export interface DashboardStreakHealth {
  currentStreakDays: number;
  activeDaysLast7: number;
  status: "building" | "stable" | "strong";
}

export interface DashboardTask {
  id: string;
  title: string;
  durationMinutes: number;
  impact: "low" | "medium" | "high";
  reason: string;
  jlpt: "N5" | "N4" | "N3" | "N2" | "N1";
}

export interface DashboardLabMockData {
  learnerName: string;
  streakDays: number;
  dueItems: number;
  overdueItems: number;
  focusArea: string;
  nextBestAction: string;
  confidenceScore: number;
  estimatedTodayMinutes: number;
  metrics: DashboardMetricSnapshot[];
  weeklyActivity: boolean[];
  skills: DashboardSkillSnapshot[];
  timeline: DashboardTimelineSnapshot[];
  taskQueue: DashboardTaskSnapshot[];
  nextRecommendedAction: DashboardNextActionSnapshot | null;
  completionTrend: DashboardTrendPoint[];
  activityMix: DashboardActivityMixPoint[];
  burnoutRisk: DashboardBurnoutRisk;
  streakHealth: DashboardStreakHealth;
  highImpactTasks: DashboardTask[];
  wins: string[];
}

export const DASHBOARD_LAB_FAKE_DATA: DashboardLabMockData = {
  learnerName: "Ari",
  streakDays: 8,
  dueItems: 23,
  overdueItems: 6,
  focusArea: "N4 grammar particles",
  nextBestAction: "Run a 12-card N4 review sprint before your next speaking session.",
  confidenceScore: 71,
  estimatedTodayMinutes: 45,
  metrics: [
    {
      id: "reviews",
      label: "Reviews",
      actual: 42,
      target: 50,
      unit: "cards",
    },
    {
      id: "minutes",
      label: "Focus Time",
      actual: 31,
      target: 45,
      unit: "min",
    },
    {
      id: "sessions",
      label: "Sessions",
      actual: 3,
      target: 4,
      unit: "sessions",
    },
  ],
  weeklyActivity: [true, true, false, true, true, true, false],
  skills: [
    {
      id: "grammar",
      label: "Grammar",
      progress: 68,
      delta: 6,
      recommendation: "Run 10 mixed particle questions.",
      jlpt: "N4",
    },
    {
      id: "kanji",
      label: "Kanji",
      progress: 74,
      delta: 2,
      recommendation: "Repeat last 6 low-confidence characters.",
      jlpt: "N4",
    },
    {
      id: "vocabulary",
      label: "Vocabulary",
      progress: 59,
      delta: 8,
      recommendation: "Prioritize verb deck first.",
      jlpt: "N3",
    },
    {
      id: "reading",
      label: "Reading",
      progress: 64,
      delta: 4,
      recommendation: "Complete one N4 short passage set.",
      jlpt: "N4",
    },
  ],
  timeline: [
    {
      id: "t1",
      time: "08:20",
      title: "Flashcard Sprint",
      detail: "12/15 correct, strongest in nouns",
      state: "done",
      impact: "medium",
    },
    {
      id: "t2",
      time: "12:40",
      title: "Grammar Drill",
      detail: "Missed 3 particle placement questions",
      state: "done",
      impact: "high",
    },
    {
      id: "t3",
      time: "19:10",
      title: "Planned Speaking Practice",
      detail: "10-minute pronunciation block",
      state: "planned",
      impact: "medium",
    },
  ],
  taskQueue: [
    {
      id: "task-queue-1",
      activityKey: "kanji",
      title: "Kanji review sprint",
      description: "Reinforce today's low-confidence N4 kanji.",
      targetMode: "items",
      targetValue: 12,
      currentValue: 8,
      completed: false,
      startPath: "/study/kanji",
    },
    {
      id: "task-queue-2",
      activityKey: "vocabulary_review",
      title: "Vocabulary retention",
      description: "Recover overdue verb cards and close weak recall gaps.",
      targetMode: "items",
      targetValue: 20,
      currentValue: 20,
      completed: true,
      startPath: "/study/words",
    },
    {
      id: "task-queue-3",
      activityKey: "speaking_conversation",
      title: "Speaking confidence block",
      description: "One short speaking round for daily fluency consistency.",
      targetMode: "sessions",
      targetValue: 1,
      currentValue: 0,
      completed: false,
      startPath: "/study",
    },
  ],
  nextRecommendedAction: {
    activityKey: "kanji",
    title: "Finish 4 more kanji cards to secure your streak trajectory.",
    startPath: "/study/kanji",
  },
  completionTrend: [
    { date: "02-06", completionPercent: 45 },
    { date: "02-07", completionPercent: 63 },
    { date: "02-08", completionPercent: 72 },
    { date: "02-09", completionPercent: 58 },
    { date: "02-10", completionPercent: 81 },
    { date: "02-11", completionPercent: 87 },
    { date: "02-12", completionPercent: 76 },
  ],
  activityMix: [
    { activityKey: "kanji", title: "Kanji", value: 24 },
    { activityKey: "vocabulary_review", title: "Vocabulary", value: 31 },
    { activityKey: "speaking_conversation", title: "Speaking", value: 9 },
    { activityKey: "grammar", title: "Grammar", value: 17 },
  ],
  burnoutRisk: {
    level: "medium",
    reason: "Consecutive high-load days with reduced speaking sessions indicate rising fatigue risk.",
  },
  streakHealth: {
    currentStreakDays: 8,
    activeDaysLast7: 5,
    status: "stable",
  },
  highImpactTasks: [
    {
      id: "task-1",
      title: "Particle correction drill",
      durationMinutes: 12,
      impact: "high",
      reason: "Most recent grammar misses were particle-related.",
      jlpt: "N4",
    },
    {
      id: "task-2",
      title: "Verb retention sprint",
      durationMinutes: 8,
      impact: "high",
      reason: "Verb deck has lowest current recall rate.",
      jlpt: "N3",
    },
    {
      id: "task-3",
      title: "Short reading check",
      durationMinutes: 10,
      impact: "medium",
      reason: "Maintains confidence before tomorrow's study block.",
      jlpt: "N4",
    },
  ],
  wins: [
    "You answered 6 kanji reviews in a row correctly.",
    "Grammar response time improved by 11% this week.",
    "Speaking streak hit 3 consecutive days.",
  ],
};
