"use client"

import { useLayoutEffect, useRef } from "react"
import type { TranscriptMessage } from "./types"

export function TranscriptView({
  transcriptMessages,
  ended,
}: {
  transcriptMessages: TranscriptMessage[]
  ended: boolean
}) {
  const log = useRef<HTMLDivElement>(null)
  const followConversation = useRef(true)

  useLayoutEffect(() => {
    const element = log.current
    if (element && followConversation.current) element.scrollTop = element.scrollHeight
  }, [transcriptMessages])

  return (
    <div
      ref={log}
      tabIndex={0}
      role="log"
      aria-label={ended ? "Transcript" : "Live transcript"}
      aria-relevant="additions text"
      className="h-[clamp(12rem,35dvh,24rem)] overflow-y-auto overscroll-contain pr-3 md:h-[clamp(16rem,43dvh,32rem)]"
      onScroll={({ currentTarget }) => {
        followConversation.current =
          currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 32
      }}
    >
      {transcriptMessages.length === 0 ? (
        <p className="py-5 text-muted-foreground">
          {ended ? "No transcript was received." : "Your conversation will appear here as you speak."}
        </p>
      ) : (
        transcriptMessages.map((message) => (
          <div key={message.id} className="border-b border-border py-3">
            <p
              className={`mb-1 text-sm font-semibold ${message.role === "user" ? "text-primary" : "text-success"}`}
            >
              {message.role === "user" ? "You" : "AI partner"}
            </p>
            <p
              lang="ja"
              className={`leading-relaxed wrap-anywhere sm:text-lg ${message.isPartial ? "text-muted-foreground" : ""}`}
            >
              {message.text}
              {message.isPartial && "…"}
            </p>
          </div>
        ))
      )}
    </div>
  )
}
