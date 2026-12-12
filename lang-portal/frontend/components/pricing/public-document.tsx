import { ArrowUp, ChevronDown } from "lucide-react"
import type { ReactNode } from "react"
import styles from "./public-document.module.css"

type DocumentProps = {
  title: string
  subtitle?: ReactNode
  updated: string
  sections: { id: string; title: string; body: ReactNode }[]
  children?: ReactNode
}

export function PublicDocument({ title, subtitle, updated, sections, children }: DocumentProps) {
  const contents = (
    <ol className={styles.links}>
      {sections.map((section, index) => (
        <li key={section.id}>
          <a href={`#${section.id}`}>
            <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            {section.title}
          </a>
        </li>
      ))}
    </ol>
  )

  return (
    <article className={`wrap ${styles.document}`} id="document-start">
      <header className={styles.header}>
        <div>
          <h1>{title}</h1>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <p className={styles.date}>
          Last updated:{" "}
          <time dateTime={updated}>
            {new Date(updated).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}
          </time>
        </p>
      </header>

      <div className={styles.layout}>
        <nav className={styles.sidebar} aria-label="On this page">
          <h2>On this page</h2>
          {contents}
        </nav>
        <details className={styles.menu}>
          <summary>
            On this page <ChevronDown size={19} aria-hidden="true" />
          </summary>
          {contents}
        </details>

        <div className={styles.content}>
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`}>
              <h2 id={`${section.id}-heading`}>
                <span>{index + 1}.</span> {section.title}
              </h2>
              {section.body}
            </section>
          ))}
          {children ? <aside>{children}</aside> : null}
          <a className={styles.back} href="#document-start">
            Back to top <ArrowUp size={18} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  )
}
