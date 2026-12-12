import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { ArrowRight } from "lucide-react"
import { useWordBuilderStore } from "@/stores/word-builder-store"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import type { WordBuilderConfig as Config } from "@/types/api"

const switches = [
  ["show_hints", "Show meanings and readings"],
  ["auto_validate", "Check words as I build"],
  ["auto_clear_on_success", "Clear the slots after a correct word"],
] as const

type Props = { onStart: (config: Config) => void; isLoading: boolean; error: boolean }

export function WordBuilderConfig({ onStart, isLoading, error }: Props) {
  const profile = useUserSettings()
  const { preferences: draft, setPreferences } = useWordBuilderStore(profile.data?.current_jlpt_level)
  const level = draft.jlpt_level
  return (
    <div className="grid items-start gap-6 border-y border-border md:grid-cols-[36%_1fr] md:gap-10">
      <div className="flex items-center justify-center gap-4 self-stretch bg-[var(--blue)] p-4 text-[var(--paper)] md:flex-col">
        <span className="font-serif text-5xl font-bold md:text-6xl" lang="ja">
          熟語
        </span>
        <LearnerMochi pose="think" alt="" width={260} height={230} className="w-24 md:w-48" />
      </div>
      <fieldset disabled={isLoading} className="space-y-6 pb-6 md:py-8 md:pr-6">
        <legend className="sr-only">Game settings</legend>
        <p className="text-xl font-semibold tracking-tight">
          How many words can you make with two to four kanji?
        </p>
        <div className="grid grid-cols-2 gap-4">
          <label>
            JLPT level
            <select
              className="mt-2 block h-11 w-full border border-border bg-background px-2"
              value={level}
              onChange={(e) => setPreferences({ ...draft, jlpt_level: Number(e.target.value) })}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option value={n} key={n}>
                  N{n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Time limit
            <select
              className="mt-2 block h-11 w-full border border-border bg-background px-2"
              value={draft.time_limit}
              onChange={(e) => setPreferences({ ...draft, time_limit: Number(e.target.value) })}
            >
              {[3, 5, 10].map((n) => (
                <option value={n * 60} key={n}>
                  {n} minutes
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="divide-y divide-border border-y border-border">
          {switches.map(([key, title]) => (
            <label className="flex min-h-12 items-center justify-between gap-5 py-2" key={key}>
              {title}
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={draft[key]}
                onChange={(e) => setPreferences({ ...draft, [key]: e.target.checked })}
              />
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            Couldn’t load a playable set. Try again or pick a different level.
          </p>
        )}
        <button
          type="button"
          disabled={profile.isLoading}
          className="inline-flex min-h-12 items-center gap-6 bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-60"
          onClick={() => {
            setPreferences(draft)
            onStart({ jlpt_level: level, time_limit: draft.time_limit })
          }}
        >
          {isLoading ? "Preparing…" : "Start game"} <ArrowRight className="size-5" />
        </button>
      </fieldset>
    </div>
  )
}
