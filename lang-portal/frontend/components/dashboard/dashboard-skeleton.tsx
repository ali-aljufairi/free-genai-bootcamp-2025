import { LearnerMochi } from "@/components/coach/mochi-rewards"
import styles from "./dashboard.module.css"

export function DashboardSkeleton() {
  return (
    <div className={styles.dashboard} role="status">
      <div className={styles.hero}>
        <div className={styles.copy}>
          <p>Loading your dashboard…</p>
        </div>
        <LearnerMochi className={styles.mochi} pose="think" alt="" width={640} height={569} />
      </div>
      <div className={styles.loading} aria-hidden="true" />
    </div>
  )
}
