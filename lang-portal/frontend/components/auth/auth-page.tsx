import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { AuthPanel, type AuthMode } from "./auth-panel"
import styles from "./auth.module.css"

const greetings = {
  "sign-in": { japanese: "おかえり", english: "Welcome back.", pose: "hello" },
  "sign-up": { japanese: "はじめまして", english: "Nice to meet you.", pose: "cheer" },
  "sso-callback": { japanese: "ちょっと待って", english: "Just a moment.", pose: "think" },
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const greeting = greetings[mode]
  return (
    <div className={styles.page}>
      <div className={styles.sky}>
        <Link href="/" className={styles.brand} aria-label="Sorami home">
          <Image src="/logo.svg" alt="" width={48} height={48} />
          Sorami
        </Link>
        <div className={styles.greeting}>
          <p lang="ja">
            {greeting.japanese}
            <span>。</span>
          </p>
          <p>{greeting.english}</p>
        </div>
        <Image
          src={`/mochi/${greeting.pose}.svg`}
          alt=""
          width={640}
          height={569}
          priority
          className={styles.mochi}
        />
      </div>
      <section className={styles.panel}>
        <div className={styles.form}>
          <h1 className="sr-only">
            {mode === "sign-up" ? "Create your Sorami account" : "Access your Sorami account"}
          </h1>
          <Suspense fallback={<p role="status">Loading…</p>}>
            <AuthPanel mode={mode} />
          </Suspense>
        </div>
        <div className={styles.links}>
          <Link href="/terms">Terms of service</Link>
          <Link href="/privacy">Privacy policy</Link>
        </div>
      </section>
    </div>
  )
}
