"use client"

import { RotateCcw } from "lucide-react"
import { useEffect, useRef } from "react"

export function VoiceSaveRetry({ retry, leave }: { retry: () => void; leave: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.scrollIntoView({ block: "nearest" })
  }, [])

  return (
    <div ref={panel} className="space-y-3 scroll-mb-4">
      <p role="alert" className="font-medium text-destructive">
        We couldn’t confirm the save. Your transcript is still here.
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <button type="button" className="action grow sm:grow-0" onClick={retry}>
          Retry save <RotateCcw aria-hidden />
        </button>
        <button type="button" className="text-link min-h-11" onClick={leave}>
          Leave without saving
        </button>
      </div>
    </div>
  )
}
