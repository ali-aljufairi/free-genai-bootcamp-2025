import { Badge } from "@/components/ui/badge";
import type { DashboardLabMockData } from "@/lib/dashboard-lab/mock-data";

interface ConsistencyCoachProps {
  data: DashboardLabMockData;
}

const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];

export function ConsistencyCoach({ data }: ConsistencyCoachProps) {
  const activeDays = data.weeklyActivity.filter(Boolean).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="secondary">{data.streakDays}-day streak</Badge>
        <span className="text-sm text-muted-foreground">
          {activeDays}/7 active days this week
        </span>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {data.weeklyActivity.map((active, index) => (
          <div key={`${dayLabels[index]}-${index}`} className="space-y-2 text-center">
            <p className="text-xs text-muted-foreground">{dayLabels[index]}</p>
            <div
              className={
                active
                  ? "h-8 rounded-md border border-blue-300/60 bg-blue-500/80"
                  : "h-8 rounded-md border border-border/60 bg-background/40"
              }
            />
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-border/60 bg-background/40 p-4">
        <p className="text-sm font-medium">Consistency note</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Keep the streak alive by finishing {data.dueItems} due review items before bedtime.
        </p>
      </div>
    </div>
  );
}
