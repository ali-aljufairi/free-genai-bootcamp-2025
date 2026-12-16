import { useQuery } from "@tanstack/react-query"
import { ArrowRight, ChevronDown, SlidersHorizontal } from "lucide-react"
import { useLayoutEffect, useRef } from "react"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { useAuth } from "@clerk/nextjs"
import { coursesQuery, groupsQuery } from "@/hooks/api/study-queries"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import { PARTS_OF_SPEECH, PART_OF_SPEECH_LABELS } from "@/types/pos-enum"
import { cardFields, questionTypes, type Preferences } from "./preferences"
import { subjects, type Subject } from "./session"
import styles from "./settings-layout.module.css"

type SetupProps = {
  settingsOnly?: boolean
  subject: Subject
  review: boolean
  courses: boolean
  draft: Preferences
  update: (changes: Partial<Preferences>) => void
  onStart: () => void
  panel?: { answered: number; total: number; onResume: () => void }
  pending: boolean
  error?: string
}

const control =
  "mt-1 block h-11 w-full min-w-0 truncate rounded-sm border border-border bg-background px-3 font-normal text-foreground"
const label = "block min-w-0 text-sm font-medium text-muted-foreground"
const toggle =
  "relative min-h-11 min-w-11 px-1 text-base font-medium text-muted-foreground hover:text-primary aria-pressed:font-bold aria-pressed:text-primary aria-pressed:after:absolute aria-pressed:after:inset-x-0 aria-pressed:after:bottom-0 aria-pressed:after:h-0.5 aria-pressed:after:bg-primary"

export function Setup({
  settingsOnly = false,
  subject,
  review,
  courses,
  draft: p,
  update,
  onStart,
  panel,
  pending,
  error,
}: SetupProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const inSession = Boolean(panel)
  useLayoutEffect(() => {
    if (inSession) heading.current?.focus({ preventScroll: true })
  }, [inSession])

  const group = inSession ? "grid min-w-0 gap-3" : "grid min-w-0 gap-4 sm:grid-cols-2"
  const options = inSession ? "space-y-3 pb-3" : "grid gap-4 pb-4 lg:grid-cols-2"
  const client = useApiClient()
  const api = createApiService(client)
  const { userId } = useAuth()
  const words = !review && subject === "words"
  const allowGroup = !review && !courses && (subject === "kanji" || (words && p.course === null))
  const fields = subject === "words" || subject === "kanji" ? cardFields[subject] : null
  const types = subject === "grammar" || subject === "reading" ? questionTypes[subject] : null
  const courseList = useQuery({ ...coursesQuery(client, userId), enabled: words })
  const unitList = useQuery({
    queryKey: ["units", userId, p.course],
    queryFn: () => api.flashcardsV2.units(p.course!),
    enabled: words && p.course !== null,
    retry: false,
  })
  const groupList = useQuery({ ...groupsQuery(client, userId), enabled: allowGroup })

  const available = (courseList.data ?? []).filter((course) => courses || course.level === p.level)
  const automatic = review && p.automaticReview
  const kanjiFields = subject === "kanji" && !automatic
  const kanjiAnswers = kanjiFields ? cardFields.kanji.filter((_, index) => p.ask[index]) : []
  const invalidFields =
    fields &&
    !automatic &&
    (!p.ask.some(Boolean) || !p.show.some(Boolean) || p.ask.some((ask, i) => ask && p.show[i]))
  const staleCourse = words && p.course !== null && !available.some((c) => c.id === p.course)
  const staleUnit = words && p.unit !== null && !(unitList.data ?? []).some((u) => u.id === p.unit)
  const staleGroup =
    allowGroup && p.group !== null && !(groupList.data ?? []).some((g) => Number(g.id) === p.group)
  const disabled =
    pending || invalidFields || (courses && p.course === null) || staleCourse || staleUnit || staleGroup

  function fieldMode(i: number, mode: string) {
    const show = p.show.map((value, index) => (index === i ? mode === "show" : value))
    const ask = p.ask.map((value, index) => (index === i ? mode === "ask" : value))
    update({ show, ask })
  }

  const timeTarget = (
    <label className={label}>
      Time target per question
      <select
        className={control}
        value={p.timerDuration}
        onChange={(e) => update({ timerDuration: Number(e.target.value) })}
      >
        <option value={0}>Off</option>
        {[10, 15, 20, 30, 60].map((value) => (
          <option key={value} value={value}>
            {value} seconds
          </option>
        ))}
      </select>
    </label>
  )

  const form = (
    <form
      className={panel ? styles.panel : settingsOnly ? "min-w-0" : "min-w-0 lg:pt-4 lg:pr-7"}
      aria-labelledby={panel ? "practice-settings-heading" : undefined}
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled) onStart()
      }}
    >
      {panel && (
        <h2 id="practice-settings-heading" ref={heading} tabIndex={-1} className={styles.heading}>
          Practice settings
        </h2>
      )}
      <fieldset disabled={pending} className={panel ? styles.fields : "min-w-0 space-y-4"}>
        {panel && (
          <section aria-labelledby="immediate-practice-settings" className="space-y-2">
            <h3 id="immediate-practice-settings" className="font-semibold">
              Applies now
            </h3>
            {timeTarget}
          </section>
        )}
        <div className="space-y-3">
          {panel && (
            <div className="space-y-1 border-t border-border pt-3">
              <h3 className="font-semibold">Starts a new set</h3>
              {panel.answered > 0 && (
                <p className="text-sm text-muted-foreground">
                  You’ve answered {panel.answered} of {panel.total}. Starting a new set discards those
                  answers.
                </p>
              )}
            </div>
          )}
          {!review && !courses && (
            <fieldset className="min-w-0">
              <legend className={label}>JLPT level</legend>
              <div className="flex justify-between border-b border-border">
                {[5, 4, 3, 2, 1].map((level) => (
                  <button
                    key={level}
                    className={toggle}
                    type="button"
                    aria-pressed={p.level === level}
                    onClick={() => update({ level, otherLevels: [], course: null, unit: null })}
                  >
                    N{level}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {words && (
            <div className={group}>
              <label className={label}>
                Course
                <select
                  className={control}
                  value={p.course ?? ""}
                  onChange={(event) => {
                    const course = available.find((c) => c.id === Number(event.target.value))
                    update({
                      course: course?.id ?? null,
                      unit: null,
                      group: null,
                      level: course?.level ?? p.level,
                      otherLevels: [],
                    })
                  }}
                >
                  <option value="">{courses ? "Choose a course" : "All vocabulary"}</option>
                  {staleCourse && (
                    <option value={p.course ?? ""}>
                      {courseList.isLoading ? "Loading…" : "Select another course"}
                    </option>
                  )}
                  {available.map((course) => (
                    <option key={course.id} value={course.id}>
                      {courses ? `N${course.level} · ` : ""}
                      {course.name}
                    </option>
                  ))}
                </select>
              </label>
              {p.course !== null && (
                <label className={label}>
                  Unit
                  <select
                    className={control}
                    value={p.unit ?? ""}
                    onChange={(e) => update({ unit: Number(e.target.value) || null })}
                  >
                    <option value="">All units</option>
                    {staleUnit && (
                      <option value={p.unit ?? ""}>
                        {unitList.isLoading ? "Loading…" : "Select another unit"}
                      </option>
                    )}
                    {(unitList.data ?? []).map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.title || unit.name || unit.path}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(courseList.isError || unitList.isError) && (
                <button
                  type="button"
                  className="min-h-11 text-left text-sm text-primary underline"
                  onClick={() => (courseList.isError ? courseList.refetch() : unitList.refetch())}
                >
                  Couldn’t load course data. Retry
                </button>
              )}
              {courses && courseList.isSuccess && !available.length && (
                <p role="status">No courses are available.</p>
              )}
            </div>
          )}
          <div className={group}>
            {allowGroup && (
              <label className={label}>
                {words ? "Word group" : "Kanji group"}
                <select
                  className={control}
                  value={p.group ?? ""}
                  onChange={(e) => update({ group: Number(e.target.value) || null })}
                >
                  <option value="">All groups</option>
                  {staleGroup && (
                    <option value={p.group ?? ""}>
                      {groupList.isLoading ? "Loading…" : "Select another group"}
                    </option>
                  )}
                  {(groupList.data ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {types && (
              <label className={label}>
                Question type
                <select
                  className={control}
                  value={p.questionType}
                  onChange={(e) => update({ questionType: e.target.value as Preferences["questionType"] })}
                >
                  {Object.entries(types).map(([value, title]) => (
                    <option value={value} key={value}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={label}>
              Session length
              <select
                className={control}
                value={p.count}
                onChange={(e) => update({ count: Number(e.target.value) })}
              >
                {(fields ? [5, 10, 15, 20, 25, 30, 50] : [3, 5, 10, 15, 20, 25, 30]).map((n) => (
                  <option value={n} key={n}>
                    {n} {fields ? "cards" : "questions"}
                  </option>
                ))}
              </select>
            </label>
            {!review && types && (
              <label className="flex min-h-11 items-center gap-3 self-end">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={p.useSRS}
                  onChange={(e) => update({ useSRS: e.target.checked })}
                />
                Only items due for review
              </label>
            )}
          </div>
          {allowGroup && groupList.isError && (
            <button
              type="button"
              className="min-h-11 text-primary underline"
              onClick={() => groupList.refetch()}
            >
              Couldn’t load groups. Retry
            </button>
          )}
          <details className="group border-y border-border">
            <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 font-medium">
              <SlidersHorizontal className="size-4" />
              Practice options
              <ChevronDown className="ml-auto size-4 group-open:rotate-180" />
            </summary>
            <div className={options}>
              {fields && !review && !courses && (!words || !p.course) && (
                <fieldset>
                  <legend className={label}>Include other JLPT levels</legend>
                  <div className="flex flex-wrap gap-x-4">
                    {[5, 4, 3, 2, 1]
                      .filter((level) => level !== p.level)
                      .map((level) => (
                        <button
                          key={level}
                          className={toggle}
                          type="button"
                          aria-pressed={p.otherLevels.includes(level)}
                          onClick={() =>
                            update({
                              otherLevels: p.otherLevels.includes(level)
                                ? p.otherLevels.filter((n) => n !== level)
                                : [...p.otherLevels, level],
                            })
                          }
                        >
                          N{level}
                        </button>
                      ))}
                  </div>
                </fieldset>
              )}
              {fields && (
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={p.shuffle}
                    onChange={(e) => update({ shuffle: e.target.checked })}
                  />
                  Shuffle answer options
                </label>
              )}
              {fields && review && (
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-primary"
                    checked={automatic}
                    onChange={(e) => update({ automaticReview: e.target.checked })}
                  />
                  Choose fields for each card automatically
                </label>
              )}
              {fields && !automatic && (
                <div className="min-w-0 space-y-3 lg:col-span-2">
                  {kanjiFields && (
                    <fieldset className="min-w-0">
                      <legend className={label}>Practice one answer field</legend>
                      <div className="flex flex-wrap gap-x-4">
                        {cardFields.kanji.slice(1).map((field, index) => (
                          <button
                            key={field}
                            type="button"
                            className={toggle}
                            aria-pressed={
                              kanjiAnswers.length === 1 &&
                              kanjiAnswers[0] === field &&
                              p.show[0] &&
                              !p.show.slice(1).some(Boolean)
                            }
                            onClick={() =>
                              update({
                                show: cardFields.kanji.map((_, i) => i === 0),
                                ask: cardFields.kanji.map((_, i) => i === index + 1),
                              })
                            }
                          >
                            {field}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <div className={group}>
                    {fields.map((field, i) => (
                      <label className={label} key={field}>
                        {field}
                        <select
                          className={control}
                          value={p.ask[i] ? "ask" : p.show[i] ? "show" : "hide"}
                          onChange={(e) => fieldMode(i, e.target.value)}
                        >
                          <option value="show">Show on card</option>
                          <option value="ask">Ask for answer</option>
                          <option value="hide">Hide</option>
                        </select>
                      </label>
                    ))}
                  </div>
                  {kanjiAnswers.length > 1 && (
                    <p className="text-sm text-muted-foreground">
                      Each choice combines {new Intl.ListFormat("en").format(kanjiAnswers)} when available.
                      Select one matching choice for a single grade.
                    </p>
                  )}
                </div>
              )}
              {words && !p.course && (
                <fieldset className="min-w-0 lg:col-span-2">
                  <legend className={label}>Parts of speech</legend>
                  <div className="flex flex-wrap gap-x-4">
                    {PARTS_OF_SPEECH.map((part) => (
                      <button
                        className={toggle + " text-sm"}
                        type="button"
                        key={part}
                        aria-pressed={p.parts.includes(part)}
                        onClick={() =>
                          update({
                            parts: p.parts.includes(part)
                              ? p.parts.filter((name) => name !== part)
                              : [...p.parts, part],
                          })
                        }
                      >
                        {PART_OF_SPEECH_LABELS[part]}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              {!panel && timeTarget}
              <label className={label}>
                Correct answers for mastery
                <select
                  className={control}
                  value={p.requiredCorrectCount}
                  onChange={(e) => update({ requiredCorrectCount: Number(e.target.value) })}
                >
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
        </div>
        {invalidFields && (
          <p role="alert" className="text-destructive">
            Choose at least one field for the card and one for the answers.
          </p>
        )}
      </fieldset>
      <div className={panel ? styles.panelFooter : settingsOnly ? "mt-4" : styles.setupFooter}>
        {error && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className={panel ? "grid grid-cols-2 gap-2" : "flex"}>
          {panel && (
            <button
              type="button"
              disabled={pending}
              className="action justify-center px-2"
              onClick={panel.onResume}
            >
              Resume
            </button>
          )}
          <button
            type="submit"
            disabled={Boolean(disabled)}
            className={
              panel
                ? "min-h-11 rounded-sm border border-border px-2 text-sm font-semibold text-primary hover:border-primary disabled:opacity-50"
                : "action w-full justify-center sm:w-auto"
            }
          >
            {pending
              ? "Preparing…"
              : panel
                ? "Start new set"
                : settingsOnly
                  ? "Save practice settings"
                  : review
                    ? "Start review"
                    : "Start practice"}
            {!panel && <ArrowRight className="size-5" />}
          </button>
        </div>
      </div>
    </form>
  )

  if (panel || settingsOnly) return form

  return (
    <div className="grid min-w-0 items-start gap-4 border-y border-border sm:gap-6 lg:grid-cols-[36%_1fr] lg:gap-10">
      <div className="flex min-w-0 items-center justify-center self-start overflow-hidden bg-[var(--blue)] py-2 text-[var(--paper)] sm:py-4 lg:max-h-80 lg:flex-col lg:gap-3 lg:py-6">
        <span lang="ja" className="font-serif text-5xl font-bold lg:text-7xl">
          {subjects[subject].jp}
        </span>
        <LearnerMochi
          pose="hello"
          width={280}
          height={250}
          alt=""
          className="ml-6 w-20 max-w-[70%] sm:w-24 lg:ml-0 lg:w-52"
        />
      </div>
      {form}
    </div>
  )
}
