"use client"

import { motion } from "framer-motion"
import { FlashcardOptionList } from "./flashcard-option-list"
import type { Flashcard, FlashcardContent } from "@/types/api"

interface FlashcardQuestionCardProps {
    card: Flashcard
    selectedOption: number | null
    isCorrect?: boolean | null
    explanation?: string | null
    showExplanations?: boolean
    showOnlyOnIncorrect?: boolean
    renderQuestion: (card: Flashcard) => React.ReactNode
    renderOption: (option: FlashcardContent) => React.ReactNode
    onOptionSelect: (index: number) => void
    isMobile?: boolean
}

/**
 * The prompt area of a flashcard. It is rendered inside a StudyPanel (desktop)
 * or the mobile drill screen, so it draws no container of its own.
 */
export function FlashcardQuestionCard({
    card,
    selectedOption,
    isCorrect,
    explanation,
    showExplanations = true,
    showOnlyOnIncorrect = true,
    renderQuestion,
    renderOption,
    onOptionSelect,
    isMobile = false
}: FlashcardQuestionCardProps) {
    const shouldShowExplanation =
        selectedOption !== null &&
        showExplanations &&
        !!explanation &&
        (!showOnlyOnIncorrect || isCorrect === false)

    const explanationBlock = shouldShowExplanation && (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.1 }}
            className={isMobile
                ? "w-full border-t border-border px-4 py-3 text-left"
                : "w-full border-t border-border px-8 py-4 text-left"}
        >
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Explanation</p>
            <div
                className="text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: explanation }}
            />
        </motion.div>
    )

    if (isMobile) {
        return (
            <div className="flex flex-1 flex-col">
                <div className="flex flex-1 items-center justify-center px-6 py-8">
                    <motion.div
                        key={card.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.2 }}
                        className="flex min-h-[120px] w-full flex-col items-center justify-center space-y-2 text-center"
                    >
                        {renderQuestion(card)}
                    </motion.div>
                </div>
                {explanationBlock}
            </div>
        )
    }

    // Desktop: prompt centred in the upper area, explanation and options follow below hairlines.
    return (
        <div className="flex flex-1 flex-col">
            <div className="flex min-h-[260px] flex-1 items-center justify-center px-8 py-12 md:px-12 md:py-16">
                <motion.div
                    key={card.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="mx-auto w-full max-w-3xl space-y-6 text-center"
                >
                    {renderQuestion(card)}
                </motion.div>
            </div>
            {explanationBlock}
            <FlashcardOptionList
                card={card}
                selectedOption={selectedOption}
                renderOption={renderOption}
                onOptionSelect={onOptionSelect}
                isMobile={false}
            />
        </div>
    )
}
