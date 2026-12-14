"use client"

import { useState, type FormEvent } from "react"
import { useAuth } from "@clerk/nextjs"
import { finishSignup } from "./completion"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { ArrowRight, Check } from "lucide-react"
import { getLesson, lessons } from "@/lib/intro-lessons"
import { useUserSettings, useUpdateUserSettings, type SettingsPatch } from "@/hooks/api/useUserSettings"
import styles from "./learn.module.css"

const descriptions = [
  "I’m new to Japanese",
  "Everyday words and simple sentences",
  "Short conversations and familiar topics",
  "Reading and everyday discussions",
  "News and more complex writing",
  "Nuance and advanced reading",
]

export default function Onboarding({ course, completed }: { course?: string; completed?: boolean }) {
  const router = useRouter()
  const { userId } = useAuth()
  const query = useUserSettings()
  const save = useUpdateUserSettings()
  const source = getLesson(course ?? "")
  const [selection, setSelection] = useState(source)
  const [target, setTarget] = useState<string>()
  const [leaving, setLeaving] = useState(false)
  const settings = query.data
  const busy = save.isPending || leaving
  const count = target ?? String(settings?.daily_review_target ?? 20)
  const chosen = selection ?? lessons.find((l) => l.level === settings?.current_jlpt_level) ?? lessons[0]
  const finished = completed && source?.slug === chosen.slug

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings || busy) return
    const daily = Number(count)
    if (!Number.isInteger(daily) || daily < 1 || daily > 100) return
    const level = chosen.level || 5
    const updates: SettingsPatch = {}
    if (settings.current_jlpt_level !== level) updates.current_jlpt_level = level
    if (settings.daily_review_target !== daily) updates.daily_review_target = daily
    if (Object.keys(updates).length) {
      try {
        await save.mutateAsync(updates)
      } catch {
        return
      }
    }
    if (userId && finished) finishSignup(chosen.slug, userId)
    setLeaving(true)
    router.replace(finished ? "/dashboard" : "/learn/" + chosen.slug)
  }

  return (
    <div className={"wrap " + styles.setup}>
      <div className={styles.welcome}>
        <h1>Make a plan with Mochi.</h1>
        <p>Choose a starting point and how many cards you’d like to review each day.</p>
        <LearnerMochi pose="think" width={330} height={294} alt="" />
      </div>
      <div>
        {!settings &&
          (query.isError ? (
            <div role="alert">
              <p>We couldn’t load your current goal.</p>
              <button className="text-link" onClick={() => query.refetch()}>
                Try again
              </button>
            </div>
          ) : (
            <p role="status">Loading your preferences…</p>
          ))}
        {settings && (
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              <legend>Where are you starting?</legend>
              {lessons.map((l, i) => (
                <label className={styles.choice} key={l.slug}>
                  <input
                    type="radio"
                    name="lesson"
                    value={l.slug}
                    checked={chosen.slug === l.slug}
                    onChange={() => setSelection(l)}
                  />
                  <strong>{l.name}</strong>
                  <span>{descriptions[i]}</span>
                  {chosen.slug === l.slug && <Check size={20} aria-hidden />}
                </label>
              ))}
            </fieldset>
            <label className={styles.daily}>
              Daily review target
              <input
                type="number"
                required
                min="1"
                max="100"
                step="1"
                value={count}
                disabled={busy}
                inputMode="numeric"
                aria-describedby="goal-range"
                onChange={(e) => setTarget(e.target.value)}
              />
            </label>
            <p id="goal-range">1–100 cards a day. You can change this in Settings.</p>
            {save.isError && <p role="alert">Your goal wasn’t saved. Check your connection and try again.</p>}
            <button className="action" disabled={busy} type="submit">
              {busy ? "Saving…" : finished ? "Save and go to dashboard" : "Save and start lesson"}{" "}
              <ArrowRight />
            </button>
          </form>
        )}
        {!busy && (
          <Link className="text-link" href="/dashboard">
            Skip for now
          </Link>
        )}
      </div>
    </div>
  )
}
