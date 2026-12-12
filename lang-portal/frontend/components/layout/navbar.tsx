"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { UserButton, useUser } from "@clerk/nextjs"
import ThemeToggle from "@/components/layout/theme-toggle"
import { Wordmark } from "@/components/brand/seal"
import { cn } from "@/lib/utils"

const NAV_LINKS = [
  { href: "/#ai-features-section", label: "Features" },
  { href: "/#why-choose-section", label: "Why Sorami" },
  { href: "/pricing", label: "Pricing" },
]

export default function Navbar() {
  const pathname = usePathname()
  const { isSignedIn } = useUser()

  // Show navbar on homepage and public pages (pricing, terms, privacy, business-info)
  const isHomePage = pathname === "/"
  const isPublicPage = pathname === "/pricing" || pathname === "/terms" || pathname === "/privacy" || pathname === "/business-info"

  if (!isHomePage && !isPublicPage) return null

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background">
      <div className="mx-auto flex h-[var(--header-height)] max-w-7xl items-center justify-between px-6 md:px-10">
        <Link href="/" className="rounded-sm" aria-label="Sorami home">
          <Wordmark />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((link) => {
            const active = link.href === pathname
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "relative py-1 text-sm text-muted-foreground transition-colors hover:text-foreground",
                  "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100",
                  active && "text-foreground after:scale-x-100"
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <div className="hidden items-center gap-2 md:flex">
            {isSignedIn ? (
              <>
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard">Dashboard</Link>
                </Button>
                <UserButton afterSignOutUrl="/" />
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/sign-in">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/sign-up">Start free</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
