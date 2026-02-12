import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { DashboardLabMockData } from "@/lib/dashboard-lab/mock-data";
import { Plus, Minus } from "lucide-react";

interface TimelineControlsProps {
  data: DashboardLabMockData;
}

export function TimelineControls({ data }: TimelineControlsProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline">
          <Plus className="h-4 w-4" />
          Add progress
        </Button>
        <Button size="sm" variant="outline">
          <Minus className="h-4 w-4" />
          Subtract progress
        </Button>
        <Badge variant="secondary">{data.timeline.length} timeline entries</Badge>
      </div>

      <div className="space-y-3">
        {data.timeline.map((entry) => (
          <div
            key={entry.id}
            className="flex items-start gap-3 rounded-lg border border-border/60 bg-background/40 p-4"
          >
            <div className="mt-0.5 text-xs text-muted-foreground">{entry.time}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium">{entry.title}</p>
                <Badge variant={entry.state === "done" ? "secondary" : "outline"}>
                  {entry.state === "done" ? "Done" : "Planned"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{entry.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
