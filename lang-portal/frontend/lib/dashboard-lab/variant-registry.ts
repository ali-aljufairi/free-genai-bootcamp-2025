export type DashboardVariantId =
  | "action-first"
  | "consistency"
  | "mastery"
  | "plan-vs-actual"
  | "timeline";

export interface DashboardVariantMeta {
  id: DashboardVariantId;
  path: string;
  title: string;
  shortLabel: string;
  description: string;
  accentClass: string;
}

export const DASHBOARD_VARIANTS: DashboardVariantMeta[] = [
  {
    id: "action-first",
    path: "/dashboard/lab/action-first",
    title: "Action Board",
    shortLabel: "Action",
    description: "Immediate execution mode with next-best-action and quick fallback paths.",
    accentClass: "from-blue-500/30 to-cyan-500/20",
  },
  {
    id: "consistency",
    path: "/dashboard/lab/consistency",
    title: "Coach Panel",
    shortLabel: "Coach",
    description: "Diagnosis-driven mode focused on streak protection and daily playbook clarity.",
    accentClass: "from-green-500/30 to-emerald-500/20",
  },
  {
    id: "mastery",
    path: "/dashboard/lab/mastery",
    title: "Planner Grid",
    shortLabel: "Planner",
    description: "Tune per-activity load to fit available time and motivation without over-planning.",
    accentClass: "from-amber-500/30 to-orange-500/20",
  },
  {
    id: "plan-vs-actual",
    path: "/dashboard/lab/plan-vs-actual",
    title: "Analytics-First",
    shortLabel: "Insights",
    description: "Read trend signals and activity mix before deciding where to act next.",
    accentClass: "from-violet-500/30 to-fuchsia-500/20",
  },
  {
    id: "timeline",
    path: "/dashboard/lab/timeline",
    title: "Mission Timeline",
    shortLabel: "Timeline",
    description: "Story-style daily timeline with manual controls for targeted corrections.",
    accentClass: "from-rose-500/30 to-pink-500/20",
  },
];

const idSet = new Set<DashboardVariantId>(DASHBOARD_VARIANTS.map((variant) => variant.id));

export function isDashboardVariantId(value: string): value is DashboardVariantId {
  return idSet.has(value as DashboardVariantId);
}

export function getVariantById(id: DashboardVariantId): DashboardVariantMeta {
  return DASHBOARD_VARIANTS.find((variant) => variant.id === id) ?? DASHBOARD_VARIANTS[0];
}

export function getVariantByPath(pathname: string): DashboardVariantMeta | null {
  return DASHBOARD_VARIANTS.find((variant) => pathname === variant.path) ?? null;
}
