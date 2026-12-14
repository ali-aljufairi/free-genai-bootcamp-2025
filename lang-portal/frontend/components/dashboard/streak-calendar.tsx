import { Check } from "lucide-react"
import { calendarDays } from "./dashboard-data"
import styles from "./dashboard.module.css"

const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" })
const dateLabel = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" })

export function StreakCalendar({ dates, today }: { dates: string[]; today: string }) {
  const days = calendarDays(dates, today)
  const activeDays = days.filter((day) => day.studied).length

  return (
    <div className={styles.calendar}>
      <p>{activeDays === 1 ? "1 active day" : `${activeDays} active days`} in the last 4 weeks</p>
      <table>
        <caption className={styles.srOnly}>Your last 28 days of study</caption>
        <thead>
          <tr>
            {days.slice(0, 7).map(({ day, key }) => (
              <th scope="col" key={key}>
                {weekday.format(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[0, 7, 14, 21].map((start) => (
            <tr key={start}>
              {days.slice(start, start + 7).map(({ day, key, studied }) => (
                <td key={key} data-studied={studied} aria-current={key === days[27].key ? "date" : undefined}>
                  <span className={styles.srOnly}>
                    {dateLabel.format(day)}, {studied ? "studied" : "no activity"}
                  </span>
                  <span aria-hidden="true">
                    {day.getUTCDate()}
                    {studied && <Check size={13} strokeWidth={3} />}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
