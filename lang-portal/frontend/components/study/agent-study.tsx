"use client"

import { useAuth } from "@clerk/nextjs"
import { AlertCircle, ArrowRight, Check, LoaderCircle, Mail, Send } from "lucide-react"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { useRef, useState, type FormEvent } from "react"
import { useAccountProfile } from "@/hooks/api/useUserSettings"
import { useTutorPost } from "@/hooks/api/use-tutor-post"
import { ApiError } from "@/lib/api-client"

interface AgentStudyProps {
  sessionId: string
  onComplete: () => void
}

type PlanResult = {
  email_sent?: boolean
  email_recipient?: string | null
  learning_plan?: {
    current_level_assessment?: string
    weak_areas_summary?: string
    short_term_goals?: string[]
    medium_term_goals?: string[]
    long_term_goals?: string[]
    study_tips?: string[]
  }
  next_steps?: string[]
}

type PlanResponse = PlanResult & { status?: string; data?: PlanResult }

const examples = ["Prepare for JLPT N3", "Remember similar kanji", "Read a short story in Japanese"]

function PlanPreview({ result }: { result: PlanResult }) {
  const plan = result.learning_plan
  const sections = [
    ["This week", plan?.short_term_goals],
    ["This month", plan?.medium_term_goals],
    ["In three months", plan?.long_term_goals],
    ["Study tips", plan?.study_tips],
    ["Next steps", result.next_steps],
  ] as const

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      {typeof plan?.current_level_assessment === "string" && <p>{plan.current_level_assessment}</p>}
      {typeof plan?.weak_areas_summary === "string" && <p>{plan.weak_areas_summary}</p>}
      {sections.map(([title, items]) => {
        const lines = Array.isArray(items)
          ? items.filter((item) => typeof item === "string" && item.trim())
          : []
        if (!lines.length) return null
        return (
          <section key={title}>
            <h3 className="font-semibold">{title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-primary">
              {lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

export function AgentStudy({ sessionId, onComplete }: AgentStudyProps) {
  const { userId, isLoaded } = useAuth()
  if (!isLoaded) return <p role="status">Loading your account…</p>
  if (!userId) return <p role="alert">Sign in to create your study plan.</p>
  return <PlanForm key={`${userId}:${sessionId}`} onComplete={onComplete} />
}

function PlanForm({ onComplete }: Pick<AgentStudyProps, "onComplete">) {
  const post = useTutorPost()
  const profile = useAccountProfile()
  const email = profile.data?.user?.email?.trim()
  const hasAddress = email && email.includes("@") && !email.endsWith("@clerk.user")
  const [goal, setGoal] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<PlanResult | null>(null)
  const sending = useRef(false)
  const goalField = useRef<HTMLTextAreaElement>(null)
  const sent = result?.email_sent === true
  const recipient = typeof result?.email_recipient === "string" ? result.email_recipient.trim() : ""

  async function generate(event: FormEvent, preview = false) {
    event.preventDefault()
    if (sending.current || (!preview && (!hasAddress || profile.isError)) || sent) return
    sending.current = true
    setPending(true)
    setError("")
    try {
      const response = await post<PlanResponse>(
        preview ? "/api/agent/plan/preview" : "/api/agent/plan/generate",
        {
          learning_goal: goal.trim() || undefined,
        },
      )
      const data = response.data ?? response
      if (response.status && response.status !== "success") throw new Error("Plan unavailable")
      setResult(data)
      if (!preview && data.email_sent !== true) {
        setError(
          data.email_sent === false
            ? "Your plan wasn’t sent. You can try again with the same goal."
            : "We couldn’t confirm delivery. Check your inbox before trying again.",
        )
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setError("Your session expired. Sign in again to create your plan.")
      } else if (cause instanceof ApiError && cause.status === 403) {
        setError("Your account doesn’t have access to study plans.")
      } else {
        setError(
          preview
            ? "Couldn’t preview the plan. Try again."
            : "We couldn’t confirm delivery. Check your inbox before trying again.",
        )
      }
    } finally {
      sending.current = false
      setPending(false)
    }
  }

  return (
    <section className="mx-auto max-w-3xl border bg-card">
      <header className="flex items-center justify-between gap-3 bg-[var(--ice)] px-5 py-6 text-[var(--ink)] sm:px-9">
        <div className="max-w-md">
          <h2 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
            {sent ? "Your plan is on its way" : "What would you like to learn?"}
          </h2>
          <p className="mt-2 text-sm sm:text-base">
            {sent
              ? "Check your inbox for your personalized study plan."
              : "Get a study plan by email with weekly goals and resources based on your progress."}
          </p>
        </div>
        <LearnerMochi
          pose={sent ? "cheer" : "think"}
          width={152}
          height={136}
          alt=""
          className="w-20 shrink-0 sm:w-36"
        />
      </header>

      <form onSubmit={generate} className="space-y-6 p-5 sm:p-9">
        {sent ? (
          <p role="status" className="flex items-start gap-3 font-semibold text-success">
            <Check className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span className="[overflow-wrap:anywhere]">Sent to {recipient || email}</span>
          </p>
        ) : (
          <>
            <div>
              <label htmlFor="learning-goal" className="font-semibold">
                Learning goal <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <textarea
                id="learning-goal"
                ref={goalField}
                rows={3}
                value={goal}
                disabled={pending}
                onChange={(event) => {
                  setGoal(event.target.value)
                  setResult(null)
                  setError("")
                }}
                placeholder="Leave blank for a general study plan."
                className="mt-2 block w-full resize-y border border-input bg-background p-3 placeholder:text-muted-foreground"
              />
              <div className="mt-1 flex flex-wrap gap-x-5">
                {examples.map((example) => (
                  <button
                    key={example}
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setGoal(example)
                      setResult(null)
                      setError("")
                      goalField.current?.focus()
                    }}
                    className="min-h-11 text-left text-sm font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
              <div className="flex min-w-0 items-center gap-3">
                <Mail className="size-5 shrink-0 text-primary" aria-hidden />
                {profile.isPending ? (
                  <p role="status">Checking your email…</p>
                ) : profile.isError || !hasAddress ? (
                  <div>
                    <p role="alert">
                      {profile.isError
                        ? "Couldn’t load your email."
                        : "Add an email to your account before sending."}
                    </p>
                    <button
                      type="button"
                      onClick={() => void profile.refetch()}
                      className="text-link min-h-11"
                    >
                      Check again
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">Send to</p>
                    <p className="font-medium [overflow-wrap:anywhere]">{email}</p>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="text-link min-h-11"
                disabled={pending}
                onClick={(event) => void generate(event, true)}
              >
                Preview without sending
              </button>
              <button
                type="submit"
                className="action w-full sm:w-auto"
                disabled={pending || !hasAddress || profile.isError}
              >
                {pending ? (
                  <>
                    Creating plan… <LoaderCircle aria-hidden className="animate-spin" />
                  </>
                ) : (
                  <>
                    {error ? "Try again" : "Create and send"} <Send aria-hidden />
                  </>
                )}
              </button>
            </div>
          </>
        )}
        {pending && (
          <p role="status" className="text-muted-foreground">
            Gathering resources and planning your practice. This can take a minute.
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 text-destructive">
            <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
            {error}
          </p>
        )}
        {result && !sent && !error && (
          <p role="status">Preview only. Create and send generates a new plan that may differ.</p>
        )}
        {result && <PlanPreview result={result} />}
        {sent && (
          <button type="button" className="action" onClick={onComplete}>
            Finish <ArrowRight aria-hidden />
          </button>
        )}
      </form>
    </section>
  )
}
