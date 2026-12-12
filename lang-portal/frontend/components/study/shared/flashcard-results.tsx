"use client"

import { Button } from "@/components/ui/button"
import type { FlashcardResult } from "@/types/api"
import { StudyPanel, StudySection } from "./study-panel"

interface FlashcardResultsProps {
  results: FlashcardResult
  onStudyAgain: () => void
  onNewConfiguration: () => void
  isLoading: boolean
  isMobile: boolean
  isSubmitting?: boolean
}

export function FlashcardResults({
  results,
  onStudyAgain,
  onNewConfiguration,
  isLoading,
  isMobile,
  isSubmitting = false
}: FlashcardResultsProps) {
  return (
    <StudyPanel className="flex flex-col">
      <StudySection className={isMobile ? "p-6" : "p-8 md:p-12"}>
        <p className="text-sm text-muted-foreground">Session Complete</p>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <p className={`${isMobile ? "text-4xl" : "text-6xl"} font-semibold tabular-nums`}>
            {results.correct_count}/{results.total}
          </p>
          <p className={`${isMobile ? "text-lg" : "text-2xl"} tabular-nums text-muted-foreground`}>
            {Math.round(results.percentage)}% correct
          </p>
        </div>
        {isSubmitting && (
          <p className="mt-3 text-sm text-muted-foreground">Saving results...</p>
        )}
      </StudySection>

      <StudySection className={isMobile ? "grid grid-cols-1 gap-3 p-6" : "grid grid-cols-2 gap-4 p-8 md:p-12"}>
        <Button
          onClick={onStudyAgain}
          className={isMobile ? "h-12 w-full text-base" : "h-14 w-full text-lg"}
          disabled={isLoading}
        >
          {isLoading ? "Loading..." : "Study Again"}
        </Button>
        <Button
          onClick={onNewConfiguration}
          variant="outline"
          className={isMobile ? "h-12 w-full text-base" : "h-14 w-full text-lg"}
        >
          New Configuration
        </Button>
      </StudySection>
    </StudyPanel>
  )
}
