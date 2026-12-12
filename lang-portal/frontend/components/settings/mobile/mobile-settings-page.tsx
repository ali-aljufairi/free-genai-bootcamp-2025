"use client"

import { useState, useEffect } from "react"
import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { User, Brain, Languages, CheckCircle, Puzzle, Settings, ChevronRight, ArrowLeft } from "lucide-react"
import { AccountTab } from "@/components/settings/account-tab"
import { UserSettingsTab } from "@/components/settings/user-settings-tab"
import { WordFlashcardSettings } from "@/components/settings/word-flashcard-settings"
import { KanjiFlashcardSettings } from "@/components/settings/kanji-flashcard-settings"
import { GrammarQuizSettings } from "@/components/settings/grammar-quiz-settings"
import { WordBuilderSettings } from "@/components/settings/word-builder-settings"
import { useSubscription } from "@/components/subscription/subscription-gate"

type SettingsSection =
  | "account"
  | "user-settings"
  | "words"
  | "kanji"
  | "grammar"
  | "word-builder"
  | null

const settingsSections = [
  {
    id: "account" as const,
    title: "Account",
    description: "Manage your profile and account settings",
    icon: User,
  },
  {
    id: "user-settings" as const,
    title: "User Settings",
    description: "Study preferences and localization",
    icon: Settings,
  },
  {
    id: "words" as const,
    title: "Word Flashcards",
    description: "Configure word flashcard preferences",
    icon: Brain,
  },
  {
    id: "kanji" as const,
    title: "Kanji Flashcards",
    description: "Configure kanji flashcard preferences",
    icon: Languages,
  },
  {
    id: "grammar" as const,
    title: "Grammar Quiz",
    description: "Configure grammar quiz preferences",
    icon: CheckCircle,
  },
  {
    id: "word-builder" as const,
    title: "Word Builder",
    description: "Configure word builder preferences",
    icon: Puzzle,
  },
]

export function MobileSettingsPage() {
  const [activeSection, setActiveSection] = useState<SettingsSection>(null)
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const { isLoaded, hasActiveSubscription } = useSubscription()

  // Redirect non-subscribed users to pricing page
  useEffect(() => {
    if (isLoaded && !hasActiveSubscription) {
      startTransition(() => {
        router.push('/pricing')
      })
    }
  }, [isLoaded, hasActiveSubscription, router, startTransition])

  if (activeSection) {
    const activeTitle = settingsSections.find(s => s.id === activeSection)?.title

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setActiveSection(null)}
            aria-label="Back to settings"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h2 className="text-xl font-semibold">{activeTitle}</h2>
        </div>

        <section className="rounded-sm border border-border bg-card text-card-foreground p-4">
          {activeSection === "account" && <AccountTab />}
          {activeSection === "user-settings" && <UserSettingsTab />}
          {activeSection === "words" && <WordFlashcardSettings />}
          {activeSection === "kanji" && <KanjiFlashcardSettings />}
          {activeSection === "grammar" && <GrammarQuizSettings />}
          {activeSection === "word-builder" && <WordBuilderSettings />}
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your account and application preferences
        </p>
      </header>

      <section className="rounded-sm border border-border bg-card text-card-foreground">
        <ul>
          {settingsSections.map((section) => {
            const Icon = section.icon
            return (
              <li key={section.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  className="group flex w-full items-center gap-3 px-4 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground transition-colors group-hover:text-primary">{section.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">{section.description}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
