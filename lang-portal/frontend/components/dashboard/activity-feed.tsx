import { useState, useSyncExternalStore } from "react"
import { StudyLink } from "@/components/study-session/study-link"
import { ArrowUpRight, ChevronDown } from "lucide-react"
import type { useActivityDates } from "@/hooks/api/useDashboard"
import { type activityResult, sessionCount } from "./dashboard-data"
import { StreakCalendar } from "./streak-calendar"
import { StudyAction } from "./study-action"
import styles from "./dashboard.module.css"

type ActivityProps = {
  items: ReturnType<typeof activityResult>[] | undefined
  loading: boolean
  calendar: ReturnType<typeof useActivityDates>
  sessions?: number
  completed?: number
  subscribed: boolean
}

const format: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
}
const timestamp = new Intl.DateTimeFormat("en", format)
const utcTimestamp = new Intl.DateTimeFormat("en", { ...format, timeZone: "UTC" })
const subscribe = () => () => {}

export function ActivityFeed({ items, loading, calendar, sessions, completed, subscribed }: ActivityProps) {
  const [showCalendar, setShowCalendar] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const clock = useSyncExternalStore(
    subscribe,
    () => timestamp,
    () => utcTimestamp,
  )
  const preview = 4

  return (
    <section aria-label="Study history">
      <div className={styles.switcher} role="group" aria-label="History view">
        <button
          type="button"
          aria-pressed={!showCalendar}
          aria-controls="study-history"
          onClick={() => setShowCalendar(false)}
        >
          Recent activity
        </button>
        <button
          type="button"
          aria-pressed={showCalendar}
          aria-controls="study-history"
          onClick={() => setShowCalendar(true)}
        >
          Calendar
        </button>
      </div>
      <div id="study-history">
        {showCalendar ? (
          calendar.data ? (
            <StreakCalendar dates={calendar.data.dates} today={calendar.data.today} />
          ) : (
            <p className={styles.message}>
              {calendar.isLoading ? "Loading your calendar…" : "Calendar unavailable."}
            </p>
          )
        ) : items === undefined ? (
          <p className={styles.message}>{loading ? "Loading your activity…" : "Activity unavailable."}</p>
        ) : items.length === 0 ? (
          <div className={styles.empty}>
            <strong>No recent activity</strong>
            <p>Start a study session to see it here.</p>
            {subscribed ? (
              <StudyLink href="/study">
                Choose a study activity <ArrowUpRight size={18} aria-hidden="true" />
              </StudyLink>
            ) : (
              <StudyLink href="/study/courses">
                Choose a course <ArrowUpRight size={18} aria-hidden="true" />
              </StudyLink>
            )}
          </div>
        ) : (
          <>
            <ol id="activity-list" className={styles.history}>
              {items.slice(0, expanded ? items.length : preview).map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <StudyAction target={subscribed ? item : null} className={styles.row}>
                    <span>
                      <strong>{item.title}</strong>
                      <time dateTime={item.created_at}>{clock.format(new Date(item.created_at))}</time>
                    </span>
                    {item.result && <span className={styles.result}>{item.result}</span>}
                    {subscribed && (
                      <>
                        <span className={styles.srOnly}>Open activity</span>
                        <ArrowUpRight aria-hidden="true" />
                      </>
                    )}
                  </StudyAction>
                </li>
              ))}
            </ol>
            <div className={styles.historyFooter}>
              <span>{sessionCount(sessions, completed)}</span>
              {items.length > preview && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls="activity-list"
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? "Show fewer" : "Show more"} <ChevronDown size={17} aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
