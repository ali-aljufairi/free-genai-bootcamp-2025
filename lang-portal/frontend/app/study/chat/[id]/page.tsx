"use client"

import { use } from "react"
import { Chat } from "@/components/study/chat-study"
import { SessionLayout, useSessionProps } from "@/components/study/session-layout"

export default function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const sessionProps = useSessionProps(id)
  return (
    <SessionLayout title="Chat tutor" workspace>
      <Chat {...sessionProps} />
    </SessionLayout>
  )
}
