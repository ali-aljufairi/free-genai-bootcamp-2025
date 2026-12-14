"use client"

import { useState } from "react"
import { Switch } from "@/components/ui/switch"
import { useWordBuilderStore } from "@/stores/word-builder-store"
import styles from "./settings.module.css"

const options = [
  { key: "show_hints", name: "Show kanji hints", help: "See meanings and readings while you play." },
  {
    key: "auto_validate",
    name: "Check answers automatically",
    help: "Check matching words as you place each kanji.",
  },
  {
    key: "auto_clear_on_success",
    name: "Clear correct answers",
    help: "Empty the slots after you make a valid word.",
  },
] as const

export function WordBuilderSettings({ level }: { level: number }) {
  const { preferences, setPreferences } = useWordBuilderStore(level)
  const [draft, setDraft] = useState(preferences)
  const [saved, setSaved] = useState<string | null>(null)

  return (
    <form
      onChange={() => setSaved(null)}
      onSubmit={(event) => {
        event.preventDefault()
        setSaved(
          setPreferences(draft)
            ? "Word builder settings saved."
            : "Applied for this tab. Device storage is unavailable.",
        )
      }}
    >
      <div className={styles.row}>
        <label htmlFor="builder-level">JLPT level</label>
        <select
          className={styles.input}
          id="builder-level"
          value={draft.jlpt_level}
          onChange={(event) => setDraft({ ...draft, jlpt_level: Number(event.target.value) })}
        >
          {[5, 4, 3, 2, 1].map((level) => (
            <option key={level} value={level}>
              N{level}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.row}>
        <label htmlFor="builder-time">Time limit</label>
        <select
          className={styles.input}
          id="builder-time"
          value={draft.time_limit}
          onChange={(event) => setDraft({ ...draft, time_limit: Number(event.target.value) })}
        >
          {[3, 5, 10].map((minutes) => (
            <option key={minutes} value={minutes * 60}>
              {minutes} minutes
            </option>
          ))}
        </select>
      </div>
      {options.map(({ key, name, help }) => (
        <div className={styles.row} key={key}>
          <div>
            <label htmlFor={key}>{name}</label>
            <p>{help}</p>
          </div>
          <Switch
            id={key}
            checked={draft[key]}
            onCheckedChange={(value) => {
              setDraft({ ...draft, [key]: value })
              setSaved(null)
            }}
          />
        </div>
      ))}
      <div className={styles.save}>
        <button className="action" type="submit">
          Save practice settings
        </button>
        <span role="status">{saved}</span>
      </div>
    </form>
  )
}
