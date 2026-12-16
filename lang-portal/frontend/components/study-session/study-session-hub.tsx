"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { clipLibraryQuery, coursesQuery, groupsQuery } from "@/hooks/api/study-queries"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { useSearchParams } from "next/navigation"
import { useAuth } from "@clerk/nextjs"
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  GripVertical,
  ListOrdered,
  RotateCcw,
  Star,
} from "lucide-react"
import { useQuickStats } from "@/hooks/api/useDashboard"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { useStudyCardOrderStore } from "@/stores/study-card-order-store"
import { canPrefetchStudy, StudyLink, SessionButton } from "./study-link"
import { shortcutLimit, useStudyShortcuts } from "@/stores/study-shortcuts"
import { StudyShortcuts } from "./shortcuts"
import styles from "./hub.module.css"
import type { StudyOption } from "./constants"

const groupNames = ["All", "JLPT", "Speak & write", "Get help"]
const groups = [
  [],
  ["words", "kanji", "reading", "grammar"],
  ["drawing", "speech", "companion-study"],
  ["chat", "agent"],
]

export function StudySessionHub() {
  const { isSignedIn, userId } = useAuth()
  const { hasActiveSubscription, isLoaded } = useSubscription()
  const client = useApiClient()
  const cache = useQueryClient()
  useEffect(() => {
    if (!userId || !isSignedIn || !canPrefetchStudy()) return
    void cache.prefetchQuery(clipLibraryQuery(client, userId))
    void cache.prefetchQuery(coursesQuery(client, userId))
    if (isLoaded && hasActiveSubscription) void cache.prefetchQuery(groupsQuery(client, userId))
  }, [cache, client, userId, isSignedIn, isLoaded, hasActiveSubscription])
  const { data } = useQuickStats()
  const due = data?.items_in_review ?? 0
  const review = isSignedIn && hasActiveSubscription && due > 0
  const { options, customized, setCardOrder, resetOrder } = useStudyCardOrderStore()
  const { pinned, toggle, full } = useStudyShortcuts()
  const tourStep = useSearchParams().get("tour")
  const [selected, setFilter] = useState(0)
  const filter =
    tourStep && options.some((o) => o.type === tourStep) && !groups[selected].includes(tourStep)
      ? 0
      : selected
  const [editing, setEditing] = useState(false)
  const [announcement, setAnnouncement] = useState("")
  const [drag, setDrag] = useState<number | null>(null)
  const moveFocus = useRef<{ row: HTMLElement; step: number } | null>(null)

  useLayoutEffect(() => {
    const pending = moveFocus.current
    if (!pending) return
    moveFocus.current = null
    const { row, step } = pending
    const next =
      row.querySelector<HTMLButtonElement>(`[data-move="${step}"]:enabled`) ??
      row.querySelector<HTMLButtonElement>("[data-move]:enabled")
    next?.focus()
  }, [announcement])

  function move(from: number, to: number) {
    if (from === to || !options[from] || !options[to]) return
    const order = options.map((option) => option.type)
    const [item] = order.splice(from, 1)
    order.splice(to, 0, item)
    setCardOrder(order)
    setAnnouncement(`${options[from].title} moved to position ${to + 1}.`)
  }

  function item(option: StudyOption, index: number) {
    const { type, title, icon: Icon } = option
    const saved = pinned.includes(type)
    const pinLabel = (saved ? "Unpin " : "Pin ") + title
    const body = (
      <>
        <Icon size={23} strokeWidth={1.8} aria-hidden />
        <span>
          <strong>{title}</strong>
          <small>{option.description}</small>
        </span>
        {!editing && !isSignedIn && <ArrowRight className={styles.arrow} size={18} aria-hidden />}
      </>
    )
    return (
      <li
        className={styles.entry}
        data-study-type={type}
        id={`study-card-${type}`}
        key={type}
        onDragOver={(event) => {
          if (drag !== null) event.preventDefault()
        }}
        onDrop={(event) => {
          if (drag !== null) {
            event.preventDefault()
            move(drag, index)
            setDrag(null)
          }
        }}
      >
        {editing ? (
          <>
            <div
              className={styles.row}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", type)
                setDrag(index)
              }}
              onDragEnd={() => setDrag(null)}
            >
              <GripVertical size={16} aria-hidden />
              {body}
            </div>
            {[-1, 1].map((step) => {
              const earlier = step === -1
              const label = earlier ? "Move earlier" : "Move later"
              const Vertical = earlier ? ArrowUp : ArrowDown
              const Across = earlier
                ? index % 2 === 0
                  ? ArrowUpRight
                  : ArrowLeft
                : index % 2 === 0
                  ? ArrowRight
                  : ArrowDownLeft
              return (
                <button
                  key={step}
                  type="button"
                  className={styles.control}
                  data-move={step}
                  aria-label={`Move ${title} ${earlier ? "earlier" : "later"}`}
                  title={label}
                  disabled={!options[index + step]}
                  onClick={(event) => {
                    const row = event.currentTarget.closest("li")
                    if (event.detail === 0 && row) moveFocus.current = { row, step }
                    move(index, index + step)
                  }}
                >
                  <Vertical className={styles.moveSingle} size={17} aria-hidden />
                  <Across className={styles.moveGrid} size={17} aria-hidden />
                </button>
              )
            })}
          </>
        ) : (
          <>
            {option.session ? (
              <SessionButton key={type} type={type} className={styles.row}>
                {body}
              </SessionButton>
            ) : (
              <StudyLink
                eager={!!isSignedIn && groups[1].includes(type)}
                className={styles.row}
                href={`/study/${type}`}
              >
                {body}
              </StudyLink>
            )}
            {isSignedIn && (
              <button
                type="button"
                aria-pressed={saved}
                aria-label={pinLabel}
                title={full && !saved ? "Unpin an activity to add another" : pinLabel}
                className={styles.control}
                disabled={full && !saved}
                onClick={() => {
                  const stored = toggle(type)
                  const message = saved ? title + " unpinned." : title + " pinned."
                  setAnnouncement(stored === false ? message + " Saved for this tab only." : message)
                }}
              >
                <Star aria-hidden size={21} strokeWidth={1.7} />
              </button>
            )}
          </>
        )}
      </li>
    )
  }

  function category(title: string, ids: string[]) {
    return (
      <section>
        <h3>{title}</h3>
        <ol>{options.filter((option) => ids.includes(option.type)).map(item)}</ol>
      </section>
    )
  }

  return (
    <div className={styles.hub}>
      <section
        id="study-hub-header"
        className="relative isolate grid grid-cols-[1fr_40%] items-center gap-y-4 overflow-hidden bg-[var(--blue)] p-5 text-[var(--paper)] sm:block sm:px-10 sm:py-9"
      >
        <div className="relative z-10 contents sm:block">
          <h1 className="max-w-[9ch] text-[clamp(1.8rem,5vw,4.6rem)] sm:max-w-[13ch] leading-[1.02] font-bold tracking-[-.05em]">
            {review ? (
              <>
                You have{" "}
                <span className="text-[var(--sun)]">
                  {due} {due === 1 ? "review" : "reviews"}.
                </span>
              </>
            ) : hasActiveSubscription ? (
              <>
                Time to <span className="text-[var(--sun)]">practice.</span>
              </>
            ) : (
              <>
                Your first <span className="text-[var(--sun)]">Japanese words.</span>
              </>
            )}
          </h1>
          <StudyLink
            href={review ? "/srs-review" : hasActiveSubscription ? "/study/words" : "/learn"}
            className="col-span-full row-start-2 inline-flex min-h-12 items-center justify-between gap-4 bg-[var(--sun)] px-4 font-semibold text-[var(--ink)] hover:underline sm:mt-5 sm:gap-8 sm:px-6 sm:text-lg"
          >
            {review ? "Review now" : hasActiveSubscription ? "Practice words" : "Try a free lesson"}
            <ArrowRight className="size-5" aria-hidden />
          </StudyLink>
        </div>
        <LearnerMochi
          width={320}
          height={285}
          pose="hello"
          alt=""
          className="col-start-2 row-start-1 z-0 max-h-24 w-full sm:absolute sm:top-[8%] sm:right-[5%] sm:max-h-[86%] sm:w-[35%]"
        />
      </section>

      {isSignedIn && !editing && !tourStep && <StudyShortcuts />}
      <section aria-labelledby="activities" className={styles.activities} data-editing={editing || undefined}>
        <div className={styles.top}>
          <h2 id="activities" className={styles.title}>
            Study activities
          </h2>
          <div className={styles.actions}>
            {editing && (
              <button type="button" onClick={resetOrder}>
                <RotateCcw size={16} />
                Reset
              </button>
            )}
            <button
              type="button"
              aria-label={editing ? "Done" : "Reorder"}
              title={editing ? "Done" : "Reorder"}
              aria-pressed={editing}
              onClick={() => {
                setFilter(0)
                setEditing(!editing)
              }}
            >
              <ListOrdered size={17} />
              {editing ? "Done" : <span className={styles.reorder}>Reorder</span>}
            </button>
            {!editing && isSignedIn ? (
              <StudyLink eager href="/study/clips">
                Clips <ArrowRight size={16} aria-hidden />
              </StudyLink>
            ) : null}
            {!editing && (
              <StudyLink href="/study/courses">
                Courses <ArrowRight size={16} aria-hidden />
              </StudyLink>
            )}
          </div>
        </div>
        {!hasActiveSubscription && isLoaded && (
          <p className="mt-1 text-sm text-muted-foreground">
            These activities require a study plan.{" "}
            <Link href="/pricing" className="font-semibold text-primary underline underline-offset-4">
              See plans
            </Link>
          </p>
        )}
        {(editing || customized) && (
          <p className="mt-2 text-sm text-muted-foreground">
            A custom order shows activities in one list.{" "}
            {editing
              ? "Choose Reset and then Done to restore categories."
              : "To restore categories, choose Reorder, Reset, then Done."}
          </p>
        )}
        {!editing && (
          <div className={styles.filters} role="group" aria-label="Filter activities">
            {groupNames.map((name, index) => (
              <button
                type="button"
                key={name}
                onClick={() => setFilter(index)}
                aria-pressed={filter === index}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
        {full && !editing && (
          <p className="mt-3 text-sm text-muted-foreground">
            {shortcutLimit} pinned. Unpin one to add another.
          </p>
        )}
        {!editing && !filter && !customized ? (
          <div className={styles.grouped}>
            <div>{category("Read & review", [...groups[1], "word-builder"])}</div>
            <div>
              {category(groupNames[2], groups[2])}
              {category(groupNames[3], groups[3])}
            </div>
          </div>
        ) : (
          <ol className={styles.flat}>
            {options.filter((option) => !filter || groups[filter].includes(option.type)).map(item)}
          </ol>
        )}
      </section>
    </div>
  )
}
