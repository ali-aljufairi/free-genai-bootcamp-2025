"use client"

import { Skeleton } from "@/components/ui/skeleton"

function SectionHeaderSkeleton() {
  return (
    <div className="border-b px-6 py-3">
      <Skeleton className="h-4 w-28" />
    </div>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />

      <div className="divide-y rounded-lg border bg-card">
        <section>
          <SectionHeaderSkeleton />
          <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-16" />
            </div>
            <Skeleton className="h-10 w-full sm:w-40" />
          </div>
        </section>

        <section>
          <SectionHeaderSkeleton />
          <div className="px-6 py-5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="mt-3 h-1.5 w-full rounded-sm" />
          </div>
          <div className="grid grid-cols-3 divide-x border-t">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="space-y-2 px-6 py-4">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-6 w-10" />
              </div>
            ))}
          </div>
        </section>

        <div className="grid md:grid-cols-2 md:divide-x">
          <section>
            <SectionHeaderSkeleton />
            <div className="px-6 py-5">
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 28 }).map((_, index) => (
                  <Skeleton key={index} className="aspect-square w-full rounded-sm" />
                ))}
              </div>
            </div>
          </section>

          <section>
            <SectionHeaderSkeleton />
            <div className="divide-y">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="space-y-2 px-6 py-3">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-2/5" />
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
