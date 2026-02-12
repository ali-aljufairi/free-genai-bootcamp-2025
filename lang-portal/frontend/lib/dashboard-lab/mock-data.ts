export interface DashboardMetricSnapshot {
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
}

export interface DashboardTimelineSnapshot {
  id: string;
  time: string;
  title: string;
  detail: string;
  state: "done" | "planned";
}

export interface DashboardLabMockData {
  learnerName: string;
  streakDays: number;
  dueItems: number;
  focusArea: string;
  nextBestAction: string;
  metrics: DashboardMetricSnapshot[];
  weeklyActivity: boolean[];
  skills: DashboardSkillSnapshot[];
  timeline: DashboardTimelineSnapshot[];
}

export const DASHBOARD_LAB_FAKE_DATA: DashboardLabMockData = {
  learnerName: "Ari",
  streakDays: 8,
  dueItems: 23,
  focusArea: "N4 grammar particles",
  nextBestAction: "Run a 12-card N4 review sprint before your next speaking session.",
  metrics: [
    {
      label: "Reviews",
      actual: 42,
      target: 50,
      unit: "cards",
    },
    {
      label: "Focus Time",
      actual: 31,
      target: 45,
      unit: "min",
    },
    {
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
    },
    {
      id: "kanji",
      label: "Kanji",
      progress: 74,
      delta: 2,
      recommendation: "Repeat last 6 low-confidence characters.",
    },
    {
      id: "vocabulary",
      label: "Vocabulary",
      progress: 59,
      delta: 8,
      recommendation: "Prioritize verb deck first.",
    },
    {
      id: "reading",
      label: "Reading",
      progress: 64,
      delta: 4,
      recommendation: "Complete one N4 short passage set.",
    },
  ],
  timeline: [
    {
      id: "t1",
      time: "08:20",
      title: "Flashcard Sprint",
      detail: "12/15 correct, strongest in nouns",
      state: "done",
    },
    {
      id: "t2",
      time: "12:40",
      title: "Grammar Drill",
      detail: "Missed 3 particle placement questions",
      state: "done",
    },
    {
      id: "t3",
      time: "19:10",
      title: "Planned Speaking Practice",
      detail: "10-minute pronunciation block",
      state: "planned",
    },
  ],
};
