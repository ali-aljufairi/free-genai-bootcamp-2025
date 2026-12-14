import Link from "next/link"
import styles from "./shell.module.css"

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className="wrap">
        <span>© {new Date().getFullYear()} Sorami</span>
        <Link href="/pricing">Pricing</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/business-info">Business info</Link>
        <a href="mailto:support@aljufairi.org">Contact</a>
      </div>
    </footer>
  )
}
