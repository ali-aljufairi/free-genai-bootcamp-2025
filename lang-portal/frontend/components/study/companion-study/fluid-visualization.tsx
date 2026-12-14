import { LearnerMochi } from "@/components/coach/mochi-rewards"

interface FluidVisualizationProps {
  connecting: boolean
  speaking: boolean
  level: number
}

export function FluidVisualization({ connecting, speaking, level }: FluidVisualizationProps) {
  const amplitude = connecting ? 0 : Math.min(1, Math.max(0, level))
  return (
    <div className="flex w-full max-w-sm items-center justify-center gap-3" aria-hidden>
      {["left", "right"].map((side) => (
        <div
          key={side}
          className={`flex h-14 flex-1 items-center justify-between gap-1 ${side === "right" ? "order-last flex-row-reverse" : ""}`}
        >
          {[0.25, 0.6, 0.36, 1, 0.62, 0.85, 0.3].map((scale) => (
            <span
              key={scale}
              className={`max-w-2 flex-1 motion-safe:transition-[height] motion-safe:duration-100 ${speaking ? "bg-[var(--sun)]" : "bg-[var(--ice)]"}`}
              style={{ height: `${8 + 92 * scale * amplitude}%` }}
            />
          ))}
        </div>
      ))}
      <LearnerMochi
        pose={connecting ? "think" : speaking ? "hello" : "cheer"}
        width={192}
        height={171}
        alt=""
        className="w-[35%] max-w-32 md:w-[48%] md:max-w-48"
      />
    </div>
  )
}
