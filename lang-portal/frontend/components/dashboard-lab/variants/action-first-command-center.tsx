import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DashboardLabMockData } from "@/lib/dashboard-lab/mock-data";
import { ArrowRight, PlayCircle } from "lucide-react";

interface ActionFirstCommandCenterProps {
  data: DashboardLabMockData;
}

export function ActionFirstCommandCenter({ data }: ActionFirstCommandCenterProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-4">
        <p className="text-sm text-blue-200">Next best action</p>
        <p className="mt-1 text-sm font-medium">{data.nextBestAction}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {data.metrics.map((metric) => {
          const progress = Math.min(Math.round((metric.actual / metric.target) * 100), 100);
          return (
            <Card key={metric.label} className="border-border/60 bg-background/40">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{metric.label}</p>
                <p className="text-lg font-semibold">
                  {metric.actual}/{metric.target} {metric.unit}
                </p>
                <p className="text-xs text-blue-300">{progress}% complete</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button>
          <PlayCircle className="h-4 w-4" />
          Resume Session
        </Button>
        <Button variant="outline">
          Open Priority Deck
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
