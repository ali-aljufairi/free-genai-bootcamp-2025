import type { ComponentType } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DASHBOARD_LAB_FAKE_DATA, type DashboardLabMockData } from "@/lib/dashboard-lab/mock-data";
import { DASHBOARD_VARIANTS, type DashboardVariantId } from "@/lib/dashboard-lab/variant-registry";
import { ActionFirstCommandCenter } from "@/components/dashboard-lab/variants/action-first-command-center";
import { ConsistencyCoach } from "@/components/dashboard-lab/variants/consistency-coach";
import { SkillMasteryBoard } from "@/components/dashboard-lab/variants/skill-mastery-board";
import { PlanVsActual } from "@/components/dashboard-lab/variants/plan-vs-actual";
import { TimelineControls } from "@/components/dashboard-lab/variants/timeline-controls";
import { VariantAnchorSwitcher } from "@/components/dashboard-lab/variant-anchor-switcher";

interface VariantComponentProps {
  data: DashboardLabMockData;
}

const variantComponentMap: Record<DashboardVariantId, ComponentType<VariantComponentProps>> = {
  "variant-action-first": ActionFirstCommandCenter,
  "variant-consistency": ConsistencyCoach,
  "variant-skill-mastery": SkillMasteryBoard,
  "variant-plan-vs-actual": PlanVsActual,
  "variant-timeline": TimelineControls,
};

export function DashboardLabLayout() {
  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">Dashboard Lab</p>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard design comparison for {DASHBOARD_LAB_FAKE_DATA.learnerName}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Every variant below uses the same fake dataset so design decisions are easy to compare without metric drift.
        </p>
      </header>

      <Card className="glass-card border-border/60">
        <CardHeader>
          <CardTitle className="text-lg">Shared Snapshot</CardTitle>
          <CardDescription>These values are intentionally reused across all five dashboard designs.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {DASHBOARD_LAB_FAKE_DATA.metrics.map((metric) => (
            <div key={metric.label} className="rounded-md border border-border/60 bg-background/40 p-3">
              <p className="text-xs text-muted-foreground">{metric.label}</p>
              <p className="text-lg font-semibold">
                {metric.actual}/{metric.target} {metric.unit}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      {DASHBOARD_VARIANTS.map((variant, index) => {
        const VariantComponent = variantComponentMap[variant.id];

        return (
          <section
            key={variant.id}
            id={variant.id}
            data-variant-id={variant.id}
            className="scroll-mt-24"
            aria-label={`${variant.title} section`}
          >
            <Card className="glass-card border-border/60 shadow-lg">
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-xl">{variant.title}</CardTitle>
                  <Badge variant="outline">Variant {index + 1}</Badge>
                </div>
                <CardDescription>{variant.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <VariantComponent data={DASHBOARD_LAB_FAKE_DATA} />
              </CardContent>
            </Card>
          </section>
        );
      })}

      <VariantAnchorSwitcher />
    </div>
  );
}
