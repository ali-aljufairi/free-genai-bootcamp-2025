import { useQuery } from "@tanstack/react-query"
import { ArrowRight, ChevronDown, SlidersHorizontal } from "lucide-react"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { useAuth } from "@clerk/nextjs"
import { coursesQuery, groupsQuery } from "@/hooks/api/study-queries"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import { PARTS_OF_SPEECH, PART_OF_SPEECH_LABELS } from "@/types/pos-enum"
import { cardFields, questionTypes, type Preferences } from "./preferences"
import { subjects, type Subject } from "./session"

type SetupProps = {
  settingsOnly?: boolean
  subject: Subject
  review: boolean
  courses: boolean
  draft: Preferences
  update: (changes: Partial<Preferences>) => void
  onStart: () => void
  onResume?: () => void
  pending: boolean
  error?: string
}

const control =
  "mt-1 block h-11 w-full min-w-0 truncate rounded-sm border border-border bg-background px-3 font-normal text-foreground"
const group = "grid min-w-0 gap-4 sm:grid-cols-2"
const label = "block min-w-0 text-sm font-medium text-muted-foreground"
const toggle =
  "relative min-h-11 px-0.5 text-base font-medium text-muted-foreground hover:text-primary aria-pressed:font-bold aria-pressed:text-primary aria-pressed:after:absolute aria-pressed:after:inset-x-0 aria-pressed:after:bottom-0 aria-pressed:after:h-0.5 aria-pressed:after:bg-primary"

export function Setup({
  settingsOnly = false,
  subject,
  review,
  courses,
  draft: p,
  update,
  onStart,
  onResume,
  pending,
  error,
}: SetupProps) {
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

  return (
    <div
      className={
        settingsOnly
          ? "min-w-0"
          : "grid min-w-0 items-start gap-4 border-y border-border sm:gap-6 lg:grid-cols-[36%_1fr] lg:gap-10"
      }
    >
      {!settingsOnly && (
        <div className="relative isolate flex min-w-0 items-center justify-center overflow-hidden bg-[var(--blue)] py-2 text-[var(--paper)] sm:py-4 lg:flex-col lg:gap-4 lg:py-8">
          <span lang="ja" className="font-serif text-5xl font-bold lg:text-7xl">
            {subjects[subject].jp}
          </span>
          <LearnerMochi
            pose="hello"
            width={280}
            height={250}
            alt=""
            className="ml-6 w-20 max-w-[70%] sm:w-24 lg:ml-0 lg:w-64"
          />
        </div>
      )}
      <form
        className={settingsOnly ? "min-w-0" : "min-w-0 pb-6 lg:py-8 lg:pr-7"}
        onSubmit={(event) => {
          event.preventDefault()
          if (!disabled) onStart()
        }}
      >
        <fieldset
          disabled={pending}
          className="min-w-0 space-y-3 [&_button]:scroll-mb-44 [&_input]:scroll-mb-44 [&_select]:scroll-mb-44 [&_summary]:scroll-mb-44"
        >
          {!review && !courses && (
            <fieldset className="min-w-0">
              <legend className={label}>JLPT level</legend>
              <div className="flex justify-between border-b border-border">
                {[5, 4, 3, 2, 1].map((level) => (
                  <button
                    key={level}
                    className={toggle + " min-w-11"}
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
                  className="text-left text-sm text-primary underline"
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
            <button type="button" className="text-primary underline" onClick={() => groupList.refetch()}>
              Couldn’t load groups. Retry
            </button>
          )}
          <details className="group border-y border-border">
            <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 font-medium">
              <SlidersHorizontal className="size-4" />
              Practice options
              <ChevronDown className="ml-auto size-4 group-open:rotate-180" />
            </summary>
            <div className="space-y-3 pb-3">
              {fields && !review && !courses && (!words || !p.course) && (
                <fieldset>
                  <legend className={label}>Include other JLPT levels</legend>
                  <div className="flex flex-wrap gap-x-4">
                    {[5, 4, 3, 2, 1]
                      .filter((level) => level !== p.level)
                      .map((level) => (
                        <button
                          key={level}
                          className={toggle + " min-w-11"}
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
                <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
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
              )}
              {words && !p.course && (
                <fieldset>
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
              <div className={group}>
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
            </div>
          </details>
          {invalidFields && (
            <p role="alert" className="text-destructive">
              Choose at least one field for the card and one for the answers.
            </p>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div
            className={
              settingsOnly ? "py-2" : "sticky bottom-0 z-10 border-t border-border bg-background py-2"
            }
          >
            {onResume && (
              <p className="mb-1 text-sm text-muted-foreground">
                Changing the question set clears your answers. Resume keeps the current set.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 sm:justify-start">
              <button type="submit" disabled={Boolean(disabled)} className="action w-full sm:w-auto">
                {settingsOnly
                  ? "Save practice settings"
                  : pending
                    ? "Preparing…"
                    : onResume
                      ? "Apply settings"
                      : review
                        ? "Start review"
                        : "Start practice"}{" "}
                <ArrowRight className="size-5" />
              </button>
              {onResume && (
                <button
                  type="button"
                  onClick={onResume}
                  className="min-h-11 font-semibold text-primary underline underline-offset-4"
                >
                  Resume session
                </button>
              )}
            </div>
          </div>
        </fieldset>
      </form>
    </div>
  )
}
