"use client"

import { useEffect } from "react"
import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AccountTab } from "@/components/settings/account-tab"
import { UserSettingsTab } from "@/components/settings/user-settings-tab"
import { WordFlashcardSettings } from "@/components/settings/word-flashcard-settings"
import { KanjiFlashcardSettings } from "@/components/settings/kanji-flashcard-settings"
import { GrammarQuizSettings } from "@/components/settings/grammar-quiz-settings"
import { WordBuilderSettings } from "@/components/settings/word-builder-settings"
import { User, Brain, Languages, CheckCircle, Puzzle, Settings, Loader2 } from "lucide-react"
import { useIsMobile } from "@/components/ui/use-mobile"
import { MobileSettingsPage } from "@/components/settings/mobile/mobile-settings-page"
import { useSubscription } from "@/components/subscription/subscription-gate"

const SETTINGS_TABS = [
  { value: "account", label: "Account", icon: User },
  { value: "user-settings", label: "User Settings", icon: Settings },
  { value: "words", label: "Word Flashcards", icon: Brain },
  { value: "kanji", label: "Kanji Flashcards", icon: Languages },
  { value: "grammar", label: "Grammar Quiz", icon: CheckCircle },
  { value: "word-builder", label: "Word Builder", icon: Puzzle },
] as const

export default function SettingsPage() {
  const isMobile = useIsMobile()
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

  // Show loading state during SSR/hydration to prevent hydration mismatch
  if (isMobile === undefined) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // Use separate mobile component for better maintainability
  if (isMobile) {
    return <MobileSettingsPage />
  }

  // Desktop layout: one container, sections as tabs on a hairline
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your account and application preferences.</p>
      </header>

      <section className="rounded-sm border border-border bg-card text-card-foreground">
        <Tabs defaultValue="account" className="w-full">
          <div className="overflow-x-auto border-b border-border">
            <TabsList className="h-auto w-max min-w-full justify-start gap-1 rounded-none bg-transparent p-0 text-muted-foreground">
              {SETTINGS_TABS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="-mb-px gap-2 whitespace-nowrap rounded-none border-b-2 border-transparent bg-transparent px-4 py-3 text-sm shadow-none hover:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="p-4 md:p-6">
            <TabsContent value="account" className="mt-0">
              <AccountTab />
            </TabsContent>

            <TabsContent value="user-settings" className="mt-0">
              <UserSettingsTab />
            </TabsContent>

            <TabsContent value="words" className="mt-0">
              <WordFlashcardSettings />
            </TabsContent>

            <TabsContent value="kanji" className="mt-0">
              <KanjiFlashcardSettings />
            </TabsContent>

            <TabsContent value="grammar" className="mt-0">
              <GrammarQuizSettings />
            </TabsContent>

            <TabsContent value="word-builder" className="mt-0">
              <WordBuilderSettings />
            </TabsContent>
          </div>
        </Tabs>
      </section>
    </div>
  )
}
