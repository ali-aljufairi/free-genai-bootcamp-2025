import { Badge } from "@/components/ui/badge";
import type { DashboardLabMockData } from "@/lib/dashboard-lab/mock-data";
import { cn } from "@/lib/utils";

interface SkillMasteryBoardProps {
  data: DashboardLabMockData;
}

export function SkillMasteryBoard({ data }: SkillMasteryBoardProps) {
  return (
    <div className="space-y-4">
      {data.skills.map((skill) => {
        const deltaLabel = skill.delta >= 0 ? `+${skill.delta}%` : `${skill.delta}%`;

        return (
          <div key={skill.id} className="rounded-lg border border-border/60 bg-background/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{skill.label}</p>
              <Badge variant="outline" className={cn(skill.delta >= 0 ? "text-green-300" : "text-red-300")}>
                {deltaLabel}
              </Badge>
            </div>

            <div className="mt-3 h-2 rounded-full bg-muted">
              <div
                className="h-2 rounded-full bg-linear-to-r from-blue-500 to-cyan-400"
                style={{ width: `${skill.progress}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{skill.progress}% mastery</span>
              <span>{skill.recommendation}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
