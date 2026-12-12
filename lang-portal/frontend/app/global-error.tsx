"use client"

import { useEffect } from "react"
import Image from "next/image"
import Link from "next/link"
import * as Sentry from "@sentry/nextjs"
import "@/styles/globals.css"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error, { tags: { location: "global-error-boundary" } })
  }, [error])
  return (
    <html lang="en">
      <body>
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-5 px-5 text-center">
          <Image src="/mochi/think.svg" width={220} height={196} alt="" />
          <h1 className="text-4xl font-bold tracking-tight">Sorami couldn’t load.</h1>
          <p>Try again, or return home and choose another lesson.</p>
          <button className="action" onClick={reset}>
            Try again
          </button>
          <Link className="text-link" href="/">
            Return home
          </Link>
        </main>
      </body>
    </html>
  )
}
