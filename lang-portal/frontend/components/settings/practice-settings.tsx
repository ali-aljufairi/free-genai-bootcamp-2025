"use client"

import { useAuth } from "@clerk/nextjs"
import { useState } from "react"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import { Setup } from "@/components/study/practice/setup"
import { initialPreferences, remember, type Preferences } from "@/components/study/practice/preferences"
import type { Subject } from "@/components/study/practice/session"
import { WordBuilderSettings } from "./word-builder-settings"
import { SoundToggle } from "@/components/study/sound-toggle"
import styles from "./settings.module.css"

const activities = [
  { id: "words", label: "Word flashcards" },
  { id: "kanji", label: "Kanji flashcards" },
  { id: "grammar", label: "Grammar quiz" },
  { id: "reading", label: "Reading quiz" },
  { id: "word-builder", label: "Word builder" },
] as const

export default function PracticeSettings({ initialActivity }: { initialActivity?: string }) {
  const { userId } = useAuth()
  return userId ? <PracticeForm key={userId} userId={userId} initialActivity={initialActivity} /> : null
}

function PracticeForm({ userId, initialActivity }: { userId: string; initialActivity?: string }) {
  const settings = useUserSettings()
  const [selected, setSelected] = useState(initialActivity)
  const { id, label } = activities.find((activity) => activity.id === selected) ?? activities[0]
  const [drafts, setDrafts] = useState<Partial<Record<Subject, Preferences>>>({})
  const [saved, setSaved] = useState<string | null>(null)
  const level = settings.data?.current_jlpt_level ?? 5

  if (settings.isLoading)
    return (
      <p role="status" className={styles.status}>
        Loading practice settings…
      </p>
    )

  return (
    <>
      <div className={styles.row}>
        <div>
          <h3>Study sounds</h3>
          <p>Play short tones for answers and completed lessons on this device.</p>
        </div>
        <SoundToggle showState className="justify-self-start text-primary" />
      </div>
      <div className={styles.row}>
        <div>
          <label htmlFor="activity">Practice activity</label>
          <p>Choose the defaults for each activity on this device.</p>
        </div>
        <select
          id="activity"
          value={id}
          onChange={(event) => {
            setSelected(event.target.value)
            setSaved(null)
          }}
          className={styles.input}
        >
          {activities.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div hidden={id !== "word-builder"}>
        <WordBuilderSettings level={level} />
      </div>
      {id !== "word-builder" && (
        <div className={styles.practice}>
          <Setup
            key={id}
            settingsOnly
            subject={id}
            review={false}
            courses={false}
            pending={false}
            draft={drafts[id] ?? initialPreferences(id, false, level, userId)}
            update={(changes) => {
              setSaved(null)
              setDrafts((previous) => ({
                ...previous,
                [id]: { ...(previous[id] ?? initialPreferences(id, false, level, userId)), ...changes },
              }))
            }}
            onStart={() => {
              const draft = drafts[id] ?? initialPreferences(id, false, level, userId)
              setSaved(
                remember(id, draft, false, userId)
                  ? label + " settings saved."
                  : "Applied for this tab. Device storage is unavailable.",
              )
            }}
          />
          <p className={styles.status} role="status">
            {saved}
          </p>
        </div>
      )}
    </>
  )
}
