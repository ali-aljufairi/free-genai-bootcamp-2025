"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { ArrowLeft, ArrowRight, X } from "lucide-react"
import { useEffect } from "react"
import { studyOptions } from "@/components/study-session/constants"
import { useSubscription } from "@/components/subscription/subscription-gate"
import styles from "@/components/layout/shell.module.css"

const tour = [
  {
    path: "/",
    step: "welcome",
    id: "hero-section",
    title: "Welcome to Sorami",
    copy: "Start with kana, or try a five-word lesson at your JLPT level.",
  },
  {
    path: "/",
    step: "preview",
    id: "lessons",
    title: "Choose a starting point",
    copy: "Hear the first sound of each lesson before you begin.",
  },
  {
    path: "/study",
    step: "tools",
    id: "study-hub-header",
    title: "Find your practice",
    copy: "Explore ten ways to study. Move your favorites to the top.",
  },
  ...studyOptions.map((o) => ({
    path: "/study",
    step: o.type,
    id: "study-card-" + o.type,
    title: o.title,
    copy: o.description,
  })),
  {
    path: "/pricing",
    step: "plans",
    id: "pricing-table-section",
    title: "Compare plans",
    copy: "Check what’s included before subscribing. The introductory lessons are free.",
  },
]

export default function TourGuide() {
  const path = usePathname()
  const step = useSearchParams().get("tour")
  const { hasActiveSubscription } = useSubscription()
  const steps = hasActiveSubscription ? tour.slice(0, -1) : tour
  const pos = steps.findIndex((item) => item.path === path && item.step === step)
  const active = steps[pos]
  useEffect(() => {
    if (!active) return
    let target: HTMLElement | null = null
    const mark = () => {
      target = document.getElementById(active.id)
      if (!target) return
      target.dataset.touring = "true"
      const area = document.getElementById("content")
      const alignTop = active.step === "plans" || (area && target.offsetHeight > area.clientHeight)
      target.scrollIntoView({ block: alignTop ? "start" : "center", behavior: "instant" })
      observer.disconnect()
    }
    const observer = new MutationObserver(mark)
    observer.observe(document.getElementById("content") ?? document.body, { childList: true, subtree: true })
    mark()
    return () => {
      observer.disconnect()
      if (target) delete target.dataset.touring
    }
  }, [active])
  if (!active) return null
  const href = (index: number) => steps[index].path + "?tour=" + steps[index].step
  return (
    <aside className={styles.tour} aria-label="Guided tour">
      <div role="status">
        <span>
          {pos + 1} / {steps.length}
        </span>
        <strong>{active.title}</strong>
        <p>{active.copy}</p>
      </div>
      <div>
        {pos > 0 && (
          <Link replace href={href(pos - 1)} aria-label="Previous step">
            <ArrowLeft size={18} />
          </Link>
        )}
        {pos === steps.length - 1 ? (
          <Link replace href={path}>
            Finish tour
          </Link>
        ) : (
          <Link replace href={href(pos + 1)}>
            Next <ArrowRight size={18} />
          </Link>
        )}
        <Link replace href={path} aria-label="Skip tour">
          <X size={19} />
        </Link>
      </div>
    </aside>
  )
}
