"use client"

import { Skeleton } from "@/components/ui/skeleton"
import { StudyPanel, StudySection } from "./study-panel"

interface FlashcardSkeletonProps {
  isMobile?: boolean
}

export function FlashcardSkeleton({ isMobile = false }: FlashcardSkeletonProps) {
  if (isMobile) {
    return (
      <div className="flex h-screen flex-col">
        <div className="border-b border-border px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <Skeleton className="h-4 w-24 rounded-xs" />
            <Skeleton className="h-4 w-16 rounded-xs" />
          </div>
          <Skeleton className="h-0.5 w-full rounded-none" />
        </div>

        <div className="flex flex-1 items-center justify-center px-6">
          <div className="w-full space-y-4 text-center">
            <Skeleton className="mx-auto h-16 w-32 rounded-xs" />
            <Skeleton className="mx-auto h-8 w-48 rounded-xs" />
            <Skeleton className="mx-auto h-6 w-36 rounded-xs" />
          </div>
        </div>

        <div className="space-y-2 border-t border-border px-4 pb-6 pt-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-xs" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <StudyPanel>
      <StudySection className="flex h-12 items-center justify-between p-0 px-6">
        <Skeleton className="h-4 w-32 rounded-xs" />
        <Skeleton className="h-4 w-40 rounded-xs" />
      </StudySection>
      <StudySection className="space-y-6 p-12 text-center">
        <Skeleton className="mx-auto h-24 w-48 rounded-xs" />
        <Skeleton className="mx-auto h-10 w-64 rounded-xs" />
        <Skeleton className="mx-auto h-6 w-48 rounded-xs" />
      </StudySection>
      <div className="grid grid-cols-2 border-t border-border">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex min-h-[104px] items-center justify-center border-b border-r border-border p-8 [&:nth-child(2n)]:border-r-0 [&:nth-last-child(-n+2)]:border-b-0">
            <Skeleton className="h-6 w-2/3 rounded-xs" />
          </div>
        ))}
      </div>
    </StudyPanel>
  )
}
