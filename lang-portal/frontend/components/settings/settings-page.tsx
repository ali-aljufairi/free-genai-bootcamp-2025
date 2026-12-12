"use client"

import { useUser } from "@clerk/nextjs"
import dynamic from "next/dynamic"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import Link from "next/link"
import { useState } from "react"
import { useLessonTopic } from "@/components/coach/lesson-context"
import { coachPage } from "@/lib/coach"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AccountTab, BillingTab } from "./account-tab"
import { UserSettingsTab } from "./user-settings-tab"
import styles from "./settings.module.css"

const PracticeSettings = dynamic(() => import("./practice-settings"), {
  ssr: false,
  loading: () => <p role="status">Loading practice settings…</p>,
})

const tabs = [
  { id: "account", label: "Account" },
  { id: "learning", label: "Learning" },
  { id: "practice", label: "Practice" },
  { id: "billing", label: "Billing" },
]

function initialTab(section?: string) {
  if (section === "user-settings") return "learning"
  if (section && ["words", "kanji", "grammar", "reading", "word-builder"].includes(section)) return "practice"
  return tabs.find((tab) => tab.id === section)?.id ?? "account"
}

export function SettingsPage({ section }: { section?: string }) {
  const { user, isLoaded } = useUser()

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <h1>
          Settings<span lang="ja">設定</span>
        </h1>
        <LearnerMochi pose="think" alt="" width={640} height={569} />
      </div>
      {!isLoaded ? (
        <p role="status" className={styles.status}>
          Loading your account…
        </p>
      ) : user ? (
        <SettingsTabs key={`${user.id}:${section}`} section={section} />
      ) : (
        <Link className="text-link" href="/sign-in?redirect_url=%2Fsettings">
          Sign in to manage your settings
        </Link>
      )}
    </div>
  )
}

function SettingsTabs({ section }: { section?: string }) {
  const [activeTab, setActiveTab] = useState(() => initialTab(section))
  useLessonTopic(undefined, coachPage("/settings/" + activeTab))
  const [visited, setVisited] = useState(() => new Set([activeTab]))
  function changeTab(tab: string) {
    setActiveTab(tab)
    setVisited((previous) => new Set(previous).add(tab))
  }

  return (
    <Tabs value={activeTab} onValueChange={changeTab} activationMode="manual">
      <TabsList className={styles.tabs} aria-label="Settings">
        {tabs.map(({ id, label }) => (
          <TabsTrigger className={styles.tab} key={id} value={id}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="account" forceMount hidden={activeTab !== "account"} className={styles.panel}>
        {visited.has("account") && <AccountTab />}
      </TabsContent>
      <TabsContent value="learning" forceMount hidden={activeTab !== "learning"} className={styles.panel}>
        {visited.has("learning") && <UserSettingsTab />}
      </TabsContent>
      <TabsContent value="practice" forceMount hidden={activeTab !== "practice"} className={styles.panel}>
        {visited.has("practice") && <PracticeSettings initialActivity={section} />}
      </TabsContent>
      <TabsContent value="billing" className={styles.panel}>
        <BillingTab />
      </TabsContent>
    </Tabs>
  )
}
