"use client"

import Link from "next/link"
import { Wordmark } from "@/components/brand/seal"
import ThemeToggle from "@/components/layout/theme-toggle"

/** Fixed top bar for small screens. It sits above the scrolling <main>, never inside it. */
export default function MobileHeader() {
  return (
    <header className="flex h-[var(--header-height)] shrink-0 items-center justify-between border-b border-border bg-background px-[var(--gutter)] md:hidden">
      <Link href="/" aria-label="Go to home" className="flex items-center gap-2 rounded-sm">
        <Wordmark />
      </Link>
      <ThemeToggle />
    </header>
  )
}
