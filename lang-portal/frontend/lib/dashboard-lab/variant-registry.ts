export type DashboardVariantId =
  | "variant-action-first"
  | "variant-consistency"
  | "variant-skill-mastery"
  | "variant-plan-vs-actual"
  | "variant-timeline";

export interface DashboardVariantMeta {
  id: DashboardVariantId;
  title: string;
  shortLabel: string;
  description: string;
}

export const DASHBOARD_VARIANTS: DashboardVariantMeta[] = [
  {
    id: "variant-action-first",
    title: "Action-First Command Center",
    shortLabel: "Action",
    description: "Immediate next-step dashboard with fast resume actions.",
  },
  {
    id: "variant-consistency",
    title: "Consistency Coach",
    shortLabel: "Streak",
    description: "Habit-focused dashboard centered around momentum and streak health.",
  },
  {
    id: "variant-skill-mastery",
    title: "Skill Mastery Board",
    shortLabel: "Mastery",
    description: "Track skill lanes and where to focus to improve weakest areas.",
  },
  {
    id: "variant-plan-vs-actual",
    title: "Plan vs Actual",
    shortLabel: "Plan",
    description: "Compares planned daily targets against actual completed work.",
  },
  {
    id: "variant-timeline",
    title: "Timeline + Controls",
    shortLabel: "Timeline",
    description: "Chronological learning view paired with quick progress controls.",
  },
];

const variantIds = new Set<string>(DASHBOARD_VARIANTS.map((variant) => variant.id));

export function isDashboardVariantId(value: string): value is DashboardVariantId {
  return variantIds.has(value);
}

export function getDashboardVariantById(id: DashboardVariantId): DashboardVariantMeta {
  return DASHBOARD_VARIANTS.find((variant) => variant.id === id) ?? DASHBOARD_VARIANTS[0];
}
