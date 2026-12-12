"use client"

import { FlashcardOptionButton } from "./flashcard-option-button"
import type { Flashcard, FlashcardContent } from "@/types/api"

interface FlashcardOptionListProps {
  card: Flashcard
  selectedOption: number | null
  renderOption: (option: FlashcardContent) => React.ReactNode
  onOptionSelect: (index: number) => void
  isMobile?: boolean
}

export function FlashcardOptionList({
  card,
  selectedOption,
  renderOption,
  onOptionSelect,
  isMobile = false
}: FlashcardOptionListProps) {
  if (isMobile) {
    return (
      <div className="space-y-2 border-t border-border px-4 pb-6 pt-4">
        {card.options.map((option, index) => {
          const isCorrectAnswer = index === card.correct_index
          const isSelectedWrong = selectedOption === index && !isCorrectAnswer
          const isUnselected = selectedOption !== null && selectedOption !== index && !isCorrectAnswer

          return (
            <FlashcardOptionButton
              key={index}
              option={option}
              index={index}
              isCorrectAnswer={isCorrectAnswer}
              isSelectedWrong={isSelectedWrong}
              isUnselected={isUnselected}
              selectedOption={selectedOption}
              renderOption={renderOption}
              onSelect={onOptionSelect}
              isMobile={true}
            />
          )
        })}
      </div>
    )
  }

  // Desktop: a 2-column grid of cells divided by hairlines, no gaps or cards.
  return (
    <div className="grid grid-cols-2 border-t border-border">
      {card.options.map((option, index) => {
        const isCorrectAnswer = index === card.correct_index
        const isSelectedWrong = selectedOption === index && !isCorrectAnswer
        const isUnselected = selectedOption !== null && selectedOption !== index && !isCorrectAnswer

        return (
          <FlashcardOptionButton
            key={index}
            option={option}
            index={index}
            isCorrectAnswer={isCorrectAnswer}
            isSelectedWrong={isSelectedWrong}
            isUnselected={isUnselected}
            selectedOption={selectedOption}
            renderOption={renderOption}
            onSelect={onOptionSelect}
            isMobile={false}
            cellClassName="border-border border-b [&:nth-child(2n)]:border-r-0 border-r [&:nth-last-child(-n+2)]:border-b-0"
          />
        )
      })}
    </div>
  )
}
