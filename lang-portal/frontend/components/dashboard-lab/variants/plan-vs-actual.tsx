import { Badge } from "@/components/ui/badge";
import type { DashboardLabMockData } from "@/lib/dashboard-lab/mock-data";

interface PlanVsActualProps {
  data: DashboardLabMockData;
}

export function PlanVsActual({ data }: PlanVsActualProps) {
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border border-border/60">
        <table className="w-full text-sm">
          <thead className="bg-background/70 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Metric</th>
              <th className="px-4 py-3 text-left font-medium">Plan</th>
              <th className="px-4 py-3 text-left font-medium">Actual</th>
              <th className="px-4 py-3 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.metrics.map((metric) => {
              const metGoal = metric.actual >= metric.target;

              return (
                <tr key={metric.label} className="border-t border-border/60">
                  <td className="px-4 py-3">{metric.label}</td>
                  <td className="px-4 py-3">
                    {metric.target} {metric.unit}
                  </td>
                  <td className="px-4 py-3">
                    {metric.actual} {metric.unit}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={metGoal ? "secondary" : "outline"}>
                      {metGoal ? "On Target" : "Behind"}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-sm text-muted-foreground">
        Focus area for catch-up: <span className="font-medium text-foreground">{data.focusArea}</span>
      </p>
    </div>
  );
}
