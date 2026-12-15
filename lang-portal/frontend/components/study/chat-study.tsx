"use client"

import { Chat as TutorChat, useChat } from "@ai-sdk/react"
import { useAuth, useClerk } from "@clerk/nextjs"
import { useQueryClient } from "@tanstack/react-query"
import { DefaultChatTransport, type UIMessage } from "ai"
import { Check, LoaderCircle, RotateCcw } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { availablePrompts, defaultModel, defaultPrompt, type TutorModel } from "@/ai/config"
import type { SystemPromptID } from "@/ai/prompts"
import { ChatInput } from "@/components/chat/chat-input"
import styles from "@/components/chat/chat.module.css"
import { ChatMessages, tutorModes } from "@/components/chat/chat-messages"
import { createTranscriptSaver, messageText, readPending } from "@/components/chat/transcript"
import { tutorFetch } from "@/hooks/api/use-tutor-post"
import { useShareLearning } from "@/hooks/use-learning-summary"
import { useStartupTiming } from "@/components/providers/page-timing"
import { ApiError } from "@/lib/api-client"

interface ChatProps {
  sessionId: string
  onComplete: () => void
}

export function Chat(props: ChatProps) {
  const { userId, sessionId, isLoaded } = useAuth()
  if (!isLoaded) return <p role="status">Loading the tutor…</p>
  if (!userId || !sessionId) return <p role="alert">Sign in to chat with the tutor.</p>
  return (
    <TutorSession key={`${sessionId}:${props.sessionId}`} {...props} owner={userId} loginId={sessionId} />
  )
}

type SessionProps = ChatProps & { owner: string; loginId: string }

function TutorSession(props: SessionProps) {
  const storageKey = `sorami:unsaved-chat:${props.owner}:${props.sessionId}`
  // The server renders the empty composer. Recover a local draft before the first interactive paint.
  const [pending, setPending] = useState<ReturnType<typeof readPending>>()
  useLayoutEffect(() => {
    const draft = readPending(storageKey, props.sessionId)
    if (draft) setPending(draft)
  }, [storageKey, props.sessionId])
  return (
    <Conversation
      key={pending ? "recovered" : "empty"}
      {...props}
      storageKey={storageKey}
      pending={pending}
    />
  )
}

function Conversation({
  owner,
  loginId,
  sessionId,
  onComplete,
  storageKey,
  pending,
}: SessionProps & {
  storageKey: string
  pending: ReturnType<typeof readPending>
}) {
  const cache = useQueryClient()
  const [shareLearning] = useShareLearning()
  const { getToken } = useAuth()
  const clerk = useClerk()
  useStartupTiming("chat_input_ready", true)
  const [model, setModel] = useState<TutorModel>(pending?.model_used ?? defaultModel)
  const [prompt, setPrompt] = useState<SystemPromptID>(pending?.prompt_used ?? defaultPrompt)
  const [input, setInput] = useState("")
  const [notice, setNotice] = useState(
    pending?.messages.at(-1)?.role === "user" ? "The reply was interrupted." : "",
  )
  const [saveError, setSaveError] = useState(
    pending ? "Recovered an unsaved chat. Save it again when you finish." : "",
  )
  const [saving, setSaving] = useState(false)
  const finishing = useRef(false)
  const sending = useRef(false)
  const mounted = useRef(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const used = useRef({ model_used: model, prompt_used: prompt })
  const edited = useRef(false)
  const [request] = useState(() =>
    tutorFetch(async () => {
      // getToken waits for Clerk JS. Never send this chat through a replacement session.
      const token = await getToken()
      return clerk.session?.id === loginId && clerk.user?.id === owner ? token : null
    }),
  )
  const [saveTranscript] = useState(() =>
    createTranscriptSaver(storageKey, request, () => {
      void cache.invalidateQueries({ queryKey: ["dashboard", owner] })
    }),
  )
  const [chat] = useState(
    () =>
      new TutorChat<UIMessage>({
        id: sessionId,
        messages: pending?.messages.map(({ id, role, content }) => ({
          id,
          role,
          parts: [{ type: "text", text: content }],
        })),
        transport: new DefaultChatTransport({ api: "/api/chat", fetch: request }),
        onFinish({ isAbort, isDisconnect, isError, finishReason, message }) {
          if (isAbort) setNotice("Response stopped.")
          else if (
            !isError &&
            (isDisconnect || !finishReason || finishReason === "error" || !messageText(message))
          ) {
            setNotice("The reply was interrupted.")
          }
        },
      }),
  )
  const { messages, status, error, sendMessage, regenerate, stop } = useChat({ chat })
  const busy = status === "submitted" || status === "streaming"
  const full = messages.length >= 200

  const save = useCallback(
    (draftOnly = false) =>
      saveTranscript(
        {
          session_id: sessionId,
          ...used.current,
          messages: chat.messages
            .map((message) => ({
              id: message.id,
              role: message.role,
              content: messageText(message),
            }))
            .filter((message) => message.content.trim()),
        },
        draftOnly,
      ),
    [chat, saveTranscript, sessionId],
  )

  useEffect(() => {
    mounted.current = true
    function leave() {
      if (!edited.current) return
      void stop()
      void save().catch(() => {
        if (mounted.current) setSaveError("Couldn’t save this chat. Try again before leaving.")
      })
    }
    function backup() {
      if (document.hidden && edited.current) void save(true).catch(() => {})
    }
    document.addEventListener("visibilitychange", backup)
    window.addEventListener("pagehide", leave)
    return () => {
      mounted.current = false
      document.removeEventListener("visibilitychange", backup)
      window.removeEventListener("pagehide", leave)
      leave()
    }
  }, [save, stop])

  async function finish() {
    if (finishing.current || busy || sending.current || !messages.length) return
    finishing.current = true
    setSaving(true)
    setSaveError("")
    try {
      await save()
    } catch (cause) {
      setSaveError(
        cause instanceof ApiError && (cause.status ?? 0) < 500
          ? cause.message
          : "Couldn’t save this chat. Your messages are still here.",
      )
      finishing.current = false
      setSaving(false)
      return
    }
    if (mounted.current) onComplete()
  }

  async function send(retry = false) {
    const text = input.trim()
    if (sending.current || finishing.current || busy || (!retry && (!text || full))) return
    sending.current = true
    edited.current = true
    setNotice("")
    setSaveError("")
    used.current = { model_used: model, prompt_used: prompt }
    const options = {
      body: {
        ...(shareLearning ? { learningSummary: true } : {}),
        selectedModel: model,
        selectedPrompt: prompt,
      },
    }
    try {
      if (retry) await regenerate(options)
      else {
        setInput("")
        field.current?.focus()
        await sendMessage({ text }, options)
      }
    } catch {
      setNotice("The message couldn’t be sent.")
    } finally {
      sending.current = false
    }
  }

  const problem =
    error instanceof ApiError && (error.status ?? 0) < 500
      ? error.message
      : error
        ? "The tutor couldn’t finish this reply. Check your connection or try another model."
        : notice

  return (
    <section aria-label="Chat tutor" className="flex min-h-0 flex-1 flex-col border bg-card">
      <header
        className={`${styles.column} grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b bg-secondary py-1.5 md:grid-cols-[auto_minmax(0,1fr)_auto]`}
      >
        <select
          aria-label="Tutor mode"
          aria-describedby="tutor-mode-description"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value as SystemPromptID)}
          disabled={busy || saving}
          className="min-h-11 min-w-0 max-w-full truncate bg-secondary text-sm font-semibold text-secondary-foreground min-[380px]:text-base sm:text-lg"
        >
          {availablePrompts.map((mode) => (
            <option key={mode.id} value={mode.id}>
              {mode.label}
            </option>
          ))}
        </select>
        <p
          id="tutor-mode-description"
          className="col-span-full row-start-2 min-w-0 pb-1 text-sm text-muted-foreground md:col-span-1 md:row-auto md:pb-0"
        >
          {tutorModes[prompt].description}
        </p>
        <button
          type="button"
          disabled={!messages.length || busy || saving}
          onClick={finish}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:px-5"
          aria-label={saving ? "Saving…" : saveError ? "Retry save" : "Save and finish"}
        >
          {saving ? (
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
          ) : (
            <Check className="size-4" aria-hidden />
          )}
          {saving ? (
            "Saving…"
          ) : saveError ? (
            "Retry save"
          ) : (
            <span>
              <span className="hidden sm:inline">Save &amp; </span>Finish
            </span>
          )}
        </button>
      </header>
      <ChatMessages
        messages={messages}
        busy={busy}
        prompt={prompt}
        onExample={(text) => {
          setInput(text)
          field.current?.focus()
        }}
      />
      {saveError && (
        <Notice role="alert" className="text-destructive">
          {saveError}
        </Notice>
      )}
      {problem && !busy && (
        <Notice role="status">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p className="min-w-0 flex-1 basis-40">{problem}</p>
            <button
              type="button"
              onClick={() => void send(true)}
              disabled={saving || !messages.length}
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"
            >
              <RotateCcw className="size-4" aria-hidden />
              Retry reply
            </button>
          </div>
        </Notice>
      )}
      {full && (
        <Notice role="status">This conversation is full. Finish to save it and start a new one.</Notice>
      )}
      <ChatInput
        field={field}
        value={input}
        onChange={setInput}
        onSend={() => void send()}
        onStop={() => void stop()}
        model={model}
        onModelChange={setModel}
        busy={busy}
        disabled={saving || full}
      />
    </section>
  )
}

function Notice({
  role,
  className = "",
  children,
}: {
  role: "alert" | "status"
  className?: string
  children: ReactNode
}) {
  return (
    <div role={role} className={`${styles.rail} shrink-0 border-t py-2 text-sm ${className}`}>
      <div className={styles.column}>{children}</div>
    </div>
  )
}
