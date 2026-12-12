import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

export function DashboardSkeleton() {
  return (
    <div role="status" className="mx-auto w-full max-w-6xl space-y-6">
      <span className="sr-only">Loading your study journal</span>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-12 w-72 max-w-full" />
        <Skeleton className="h-11 w-full rounded-full sm:w-44" />
      </div>
      <Card className="glass-card divide-y overflow-hidden rounded-2xl">
        <div className="grid grid-cols-2 gap-8 p-6 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16" />)}
        </div>
        <div className="grid gap-10 p-6 lg:grid-cols-[1.15fr_1fr]">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
        <div className="p-6">
          <Skeleton className="h-12 w-full max-w-xs" />
        </div>
      </Card>
    </div>
  )
}
