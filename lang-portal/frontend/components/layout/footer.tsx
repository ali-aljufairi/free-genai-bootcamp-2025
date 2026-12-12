import Link from "next/link"
import { Wordmark } from "@/components/brand/seal"

const linkClass = "text-muted-foreground transition-colors hover:text-foreground"

export default function Footer() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto max-w-7xl px-6 pb-10 pt-16 md:px-10">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-6">
            <Wordmark />
            <p lang="ja" className="mt-6 font-display text-3xl font-bold leading-snug md:text-4xl">
              空を見上げて、
              <br />
              言葉を学ぶ。
            </p>
            <p className="mt-2 text-sm text-muted-foreground">Look up at the sky, and learn its words.</p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 text-sm md:col-span-6 md:justify-items-end">
            <div className="space-y-3">
              <p className="eyebrow text-[0.62rem] text-muted-foreground/70">Product</p>
              <Link href="/pricing" className={`block ${linkClass}`}>
                Pricing
              </Link>
              <Link href="/sign-up" className={`block ${linkClass}`}>
                Start free
              </Link>
              <a href="mailto:support@aljufairi.org" className={`block ${linkClass}`}>
                Support
              </a>
            </div>
            <div className="space-y-3">
              <p className="eyebrow text-[0.62rem] text-muted-foreground/70">Legal</p>
              <Link href="/terms" className={`block ${linkClass}`}>
                Terms of Service
              </Link>
              <Link href="/privacy" className={`block ${linkClass}`}>
                Privacy Policy
              </Link>
              <Link href="/business-info" className={`block ${linkClass}`}>
                Business information
              </Link>
            </div>
          </nav>
        </div>

        <div className="mt-16 flex flex-col justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row">
          <span>© {new Date().getFullYear()} Sorami. All rights reserved.</span>
          <span className="eyebrow text-[0.6rem]">Made for sky-watchers · 空見</span>
        </div>
      </div>
    </footer>
  )
}
