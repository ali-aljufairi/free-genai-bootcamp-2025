import styles from "./dashboard.module.css"

const book = (
  <g transform="rotate(-10 60 60)">
    <path d="M14 22q25-7 46 9 24-16 46-9v74q-24-8-46 6-22-15-46-6Z" fill="var(--sky)" />
    <path d="M14 16q25-7 46 9 24-16 46-9v71q-24-8-46 6-22-15-46-6Z" />
    <path d="M60 25v68M76 43l15-3M76 58l15-3M76 73l15-3" />
    <path d="m24 66 11-29 12 29m-18-9h14" fill="none" stroke="var(--blue)" strokeWidth="6" />
  </g>
)

const target = (
  <>
    <circle cx="52" cy="66" r="43" fill="#ff5043" />
    <circle cx="52" cy="66" r="30" />
    <circle cx="52" cy="66" r="15" fill="#ff5043" />
    <path d="m52 66 45-44" strokeWidth="6" />
    <path d="M80 38V23l18-15v13h13L96 39Z" fill="var(--sun)" />
  </>
)

const trophy = (
  <>
    <path d="M29 24H9q0 32 29 35m51-35h20Q108 55 81 59M60 69v29" fill="none" strokeWidth="7" />
    <path d="M26 16h68Q92 76 60 76T26 16Z" fill="var(--sun)" />
    <path d="M35 104h50l-6-13H41Z" fill="var(--sky)" />
    <path d="m60 28 5 10 11 2-8 8 2 11-10-6-10 6 2-11-8-8 11-2Z" fill="#ffb21a" strokeWidth="3" />
  </>
)

interface StatsProps {
  words?: number
  due?: number
  streak?: number
}

export function StatsCards({ words, due, streak }: StatsProps) {
  const metrics = [
    { label: "Words studied", value: words, illustration: book },
    { label: "Reviews due", value: due, illustration: target },
    { label: "Day streak", value: streak, illustration: trophy },
  ]

  return (
    <dl className={styles.stats} aria-label="Study progress">
      {metrics.map(({ label, value, illustration }) => (
        <div key={label}>
          <dt>
            <svg
              viewBox="0 0 120 120"
              aria-hidden="true"
              stroke="var(--ink)"
              strokeWidth="4.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="var(--paper)"
            >
              {illustration}
            </svg>
            {label}
          </dt>
          <dd>{value === undefined ? "—" : value.toLocaleString("en")}</dd>
        </div>
      ))}
    </dl>
  )
}
