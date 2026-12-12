"use client"

import { Button } from "@/components/ui/button"
import { motion } from "framer-motion"
import { Check, X } from "lucide-react"
import { cn } from "@/lib/utils"
import type { FlashcardContent } from "@/types/api"

interface FlashcardOptionButtonProps {
  option: FlashcardContent
  index: number
  isCorrectAnswer: boolean
  isSelectedWrong: boolean
  isUnselected: boolean
  selectedOption: number | null
  renderOption: (option: FlashcardContent) => React.ReactNode
  onSelect: (index: number) => void
  isMobile?: boolean
  /** Extra classes for the grid cell wrapper (desktop) */
  cellClassName?: string
}

// Answer feedback is shown with text colour and a single edge line, never a filled background.
function getFeedbackClasses(selectedOption: number | null, isCorrectAnswer: boolean, isSelectedWrong: boolean) {
  if (selectedOption === null) return null
  if (isCorrectAnswer) {
    return "text-green-700 dark:text-green-400 font-medium before:bg-green-600 dark:before:bg-green-400 disabled:opacity-100"
  }
  if (isSelectedWrong) {
    return "text-red-700 dark:text-red-400 font-medium before:bg-red-600 dark:before:bg-red-400 disabled:opacity-100"
  }
  return "text-muted-foreground opacity-50"
}

export function FlashcardOptionButton({
  option,
  index,
  isCorrectAnswer,
  isSelectedWrong,
  isUnselected,
  selectedOption,
  renderOption,
  onSelect,
  isMobile = false,
  cellClassName,
}: FlashcardOptionButtonProps) {
  const feedback = getFeedbackClasses(selectedOption, isCorrectAnswer, isSelectedWrong)
  const answered = selectedOption !== null
  const showCorrectIcon = answered && isCorrectAnswer
  const showWrongIcon = answered && isSelectedWrong

  const feedbackIcon = showCorrectIcon ? (
    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
  ) : showWrongIcon ? (
    <X className="h-4 w-4 shrink-0" aria-hidden="true" />
  ) : null

  if (isMobile) {
    return (
      <motion.div
        key={index}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: index * 0.03 }}
      >
        <Button
          type="button"
          variant="outline"
          onClick={() => onSelect(index)}
          disabled={answered}
          className={cn(
            "relative h-auto min-h-[56px] w-full justify-start overflow-hidden rounded-xs border-border bg-card px-4 py-3 text-left text-base font-normal text-foreground whitespace-normal hover:bg-muted/50 disabled:opacity-100",
            "before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:content-['']",
            feedback,
          )}
        >
          <span className="flex w-full items-center gap-2 break-words hyphens-auto">
            <span className="min-w-0 flex-1">{renderOption(option)}</span>
            {feedbackIcon}
          </span>
        </Button>
      </motion.div>
    )
  }

  // Desktop: cells sit inside the question panel and share hairline dividers.
  return (
    <motion.div
      key={index}
      className={cellClassName}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay: index * 0.05 }}
    >
      <Button
        type="button"
        variant="ghost"
        onClick={() => onSelect(index)}
        disabled={answered}
        className={cn(
          "relative h-auto min-h-[104px] w-full justify-center overflow-hidden rounded-none px-8 py-8 text-2xl font-normal text-foreground whitespace-normal hover:bg-muted/50 disabled:opacity-100",
          "before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:content-['']",
          feedback,
        )}
      >
        <span className="flex w-full items-center justify-center gap-3 break-words text-center leading-snug hyphens-auto">
          <span>{renderOption(option)}</span>
          {feedbackIcon}
        </span>
      </Button>
    </motion.div>
  )
}
