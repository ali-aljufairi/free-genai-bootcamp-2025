"use client"

import { useState } from "react"
import { Switch } from "@/components/ui/switch"
import { useVoice } from "@/components/study/voice"
import { FuriganaSelect } from "@/components/study/furigana"
import {
  useUserSettings,
  useUpdateUserSettings,
  type SettingsPatch,
  type UserSettings,
} from "@/hooks/api/useUserSettings"
import styles from "./settings.module.css"

const levels = [
  [5, "Beginner"],
  [4, "Elementary"],
  [3, "Intermediate"],
  [2, "Upper intermediate"],
  [1, "Advanced"],
] as const

const timezones =
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : [
        "America/New_York",
        "America/Chicago",
        "America/Denver",
        "America/Los_Angeles",
        "Europe/London",
        "Europe/Paris",
        "Asia/Tokyo",
        "Asia/Shanghai",
        "Australia/Sydney",
      ]

export function UserSettingsTab() {
  const { data, isError, isPaused, refetch } = useUserSettings()
  if (!data) {
    return isError || isPaused ? (
      <p role="alert" className={styles.status}>
        We couldn’t load your learning preferences.{" "}
        <button className="text-link" onClick={() => refetch()}>
          Try again
        </button>
      </p>
    ) : (
      <p role="status" className={styles.status}>
        Loading preferences…
      </p>
    )
  }
  return <LearningForm key={data.user_id} saved={data} />
}

type Draft = Omit<SettingsPatch, "daily_review_target"> & { daily_review_target?: string }

function LearningForm({ saved }: { saved: UserSettings }) {
  const save = useUpdateUserSettings()
  const voice = useVoice()
  const [draft, setDraft] = useState<Draft>({})
  const current = { ...saved, ...draft }
  const target = Number(current.daily_review_target)
  const valid = Number.isInteger(target) && target >= 1 && target <= 100
  const changes: SettingsPatch = {}
  if (target !== saved.daily_review_target) changes.daily_review_target = target
  if (current.hide_english !== saved.hide_english) changes.hide_english = current.hide_english
  if (current.current_jlpt_level !== saved.current_jlpt_level)
    changes.current_jlpt_level = current.current_jlpt_level
  if (current.ui_language !== saved.ui_language) changes.ui_language = current.ui_language
  if (current.timezone !== saved.timezone) changes.timezone = current.timezone
  const changed = Object.keys(changes).length > 0

  function edit(fields: Draft) {
    save.reset()
    setDraft((previous) => ({ ...previous, ...fields }))
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && changed && !save.isPending) {
          save.mutate(changes, { onSuccess: () => setDraft({}) })
        }
      }}
    >
      <fieldset disabled={save.isPending}>
        <h2 className={styles.heading}>Study goals</h2>
        <div className={styles.row}>
          <div>
            <label htmlFor="current-jlpt-level">Current JLPT level</label>
            <p>Choose the level you’re studying for.</p>
          </div>
          <select
            className={styles.input}
            id="current-jlpt-level"
            value={current.current_jlpt_level}
            onChange={(event) => edit({ current_jlpt_level: Number(event.target.value) })}
          >
            {levels.map(([value, label]) => (
              <option key={value} value={value}>
                N{value} · {label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.row}>
          <div>
            <label htmlFor="study-furigana">Furigana</label>
            <p>
              Show kana above harder words and words with no JLPT level. This applies across study tools on
              this device. Reading answers stay hidden until you respond.
            </p>
          </div>
          <FuriganaSelect id="study-furigana" className={styles.input} />
        </div>
        <div className={styles.row}>
          <div>
            <label htmlFor="daily-review-target">Daily review target</label>
            <p id="target-help" className={!valid ? styles.error : undefined}>
              Enter a whole number from 1 to 100.
            </p>
          </div>
          <div className={styles.inline}>
            <input
              className={styles.input}
              id="daily-review-target"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              step={1}
              required
              value={current.daily_review_target}
              aria-invalid={!valid}
              aria-describedby="target-help"
              onChange={(event) => edit({ daily_review_target: event.target.value })}
            />
            <span>reviews per day</span>
          </div>
        </div>
        <div className={styles.row}>
          <div>
            <label htmlFor="hide-english">Hide English translations</label>
            <p>Questions and answer choices can still include English.</p>
          </div>
          <Switch
            id="hide-english"
            checked={current.hide_english}
            disabled={save.isPending}
            onCheckedChange={(hide_english) => edit({ hide_english })}
          />
        </div>

        {voice && (
          <div className={styles.row}>
            <div>
              <label htmlFor="openai-voice">Try OpenAI pronunciation</label>
              <p id="voice-help">
                On this device, send the Japanese words and example sentences you play to OpenAI for
                AI-generated speech. Recordings play first. Your device voice takes over if needed.
              </p>
            </div>
            <Switch
              id="openai-voice"
              aria-describedby="voice-help"
              checked={voice[0]}
              onCheckedChange={voice[1]}
            />
          </div>
        )}
        <h2 className={styles.heading}>Language and region</h2>
        <div className={styles.row}>
          <div>
            <label htmlFor="ui-language">Preferred language</label>
            <p>Mochi uses this language when your question doesn’t specify one.</p>
          </div>
          <select
            className={styles.input}
            id="ui-language"
            value={current.ui_language}
            onChange={(event) => edit({ ui_language: event.target.value })}
          >
            <option value="en">English</option>
            <option value="ja" lang="ja">
              日本語
            </option>
            {saved.ui_language !== "en" && saved.ui_language !== "ja" && (
              <option value={saved.ui_language}>{saved.ui_language}</option>
            )}
          </select>
        </div>
        <div className={styles.row}>
          <label htmlFor="timezone">Time zone</label>
          <select
            className={styles.input}
            id="timezone"
            value={current.timezone}
            onChange={(event) => edit({ timezone: event.target.value })}
          >
            {Array.from(new Set(["UTC", ...timezones, saved.timezone])).map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <div className={styles.save}>
        <button type="submit" className="action" disabled={!changed || !valid || save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </button>
        {changed && !save.isPending && (
          <button
            type="button"
            className="text-link"
            onClick={() => {
              save.reset()
              setDraft({})
            }}
          >
            Discard changes
          </button>
        )}
        <span role="status">
          {save.isPaused
            ? "Waiting for a connection…"
            : save.isError
              ? "Couldn’t save your changes. Please try again."
              : save.isSuccess
                ? "Changes saved."
                : null}
        </span>
      </div>
    </form>
  )
}
