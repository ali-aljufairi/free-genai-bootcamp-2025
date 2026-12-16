"use client"

import { useStudySound } from "@/components/study/sound-toggle"
import { useAuth } from "@clerk/nextjs"
import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { type FormEvent, useEffect, useId, useRef, useState } from "react"
import { usePlan, useRedeemTrial } from "@/hooks/api/usePlan"
import styles from "./trial-access.module.css"

function trialError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  switch (code) {
    case "TRIAL_INVALID":
      return "This code is invalid or no longer available. Check it and try again."
    case "TRIAL_USED":
      return "You’ve already used a trial code on this account."
    case "PLAN_ACTIVE":
      return "You already have an active plan. Only Free accounts can use a trial code."
    case "SUBSCRIPTION_UNAVAILABLE":
      return "We couldn’t verify your plan. Try again in a few minutes."
    case "RATE_LIMITED":
      return "Too many attempts. Please wait a few minutes before trying again."
    default:
      return "We couldn’t confirm your trial. Check your connection and try again."
  }
}

function TrialForm({ onRedeemed }: { onRedeemed: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const [error, setError] = useState("")
  const redeem = useRedeemTrial()
  const play = useStudySound()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (redeem.isPending) return
    const code = input.current?.value.trim()
    if (!code) {
      setError("Enter your trial code.")
      input.current?.focus()
      return
    }
    setError("")
    try {
      await redeem.mutateAsync(code)
      play("unlock")
      onRedeemed()
    } catch (failure) {
      play("error")
      setError(trialError(failure))
      input.current?.focus()
    }
  }

  return (
    <form
      className={`${styles.form} ph-no-capture ph-mask`}
      data-sentry-mask=""
      onSubmit={submit}
      autoComplete="off"
    >
      <label htmlFor={id}>Trial code</label>
      <div className={styles.controls}>
        <input
          id={id}
          ref={input}
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? id + "-error" : undefined}
          readOnly={redeem.isPending}
          onChange={() => setError("")}
        />
        <button type="submit" className="action" disabled={redeem.isPending}>
          {redeem.isPending ? "Checking code…" : "Redeem code"}
        </button>
      </div>
      {error && (
        <p role="alert" id={id + "-error"}>
          {error}
        </p>
      )}
      {redeem.isPaused && <p role="status">Waiting for a connection…</p>}
    </form>
  )
}

export function TrialAccess({ billing = false }: { billing?: boolean }) {
  const { isSignedIn, isLoaded, userId } = useAuth()
  const plan = usePlan()
  const section = useRef<HTMLElement>(null)
  const Heading = billing ? "h3" : "h2"
  const endsAt = plan.data?.trial_ends_at
  const paid = plan.data && plan.data.plan !== "free" && !endsAt

  useEffect(() => {
    if (window.location.hash === "#trial") section.current?.scrollIntoView()
  }, [])

  if (paid && billing) return null

  let heading = "Try Pro free for two months"
  let description = "No card required. Your trial ends automatically with no charge."
  let action

  if (!isLoaded || (isSignedIn && !plan.data)) {
    if (plan.isError || plan.isPaused) {
      description = "We couldn’t check your plan. Reconnect or try again."
      action = (
        <button type="button" className="text-link" onClick={() => plan.refetch()} disabled={plan.isFetching}>
          Check plan again
        </button>
      )
    } else {
      action = <p role="status">Checking trial eligibility…</p>
    }
  } else if (!isSignedIn) {
    description = "Have a trial code? Sign in to use it. No card or automatic renewal."
    action = (
      <div className={styles.actions}>
        <Link href="/sign-in?redirect_url=%2Fpricing%23trial" className="action">
          Sign in to redeem <ArrowRight aria-hidden />
        </Link>
        <Link href="/sign-up?redirect_url=%2Fpricing%23trial" className="text-link">
          Create account
        </Link>
      </div>
    )
  } else if (endsAt) {
    heading = "Your Pro trial is active"
    description =
      "This trial won’t renew or charge you. You’ll return to Free unless you have a paid subscription."
    action = (
      <Link className="action" href="/study">
        Start practicing <ArrowRight aria-hidden />
      </Link>
    )
  } else if (paid) {
    heading = plan.data?.plan === "pro" ? "You have Pro" : "You have Basic"
    description = "Trial codes are only available on the Free plan."
  } else if (plan.data?.trial_used) {
    heading = "Your Pro trial has ended"
    description = "You’re back on Free. Each account can use one trial code."
  } else {
    action = <TrialForm key={userId} onRedeemed={() => section.current?.focus({ preventScroll: true })} />
  }

  return (
    <section
      ref={section}
      id="trial"
      tabIndex={-1}
      aria-labelledby="trial-heading"
      className={billing ? styles.billing : styles.pricing}
    >
      <div className={styles.row}>
        <div aria-live="polite" aria-atomic="true">
          <Heading id="trial-heading">{heading}</Heading>
          <p>
            {endsAt && (
              <>
                Trial ends{" "}
                <time dateTime={endsAt}>
                  {new Date(endsAt).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" })}
                </time>
                .{" "}
              </>
            )}
            {description}
          </p>
        </div>
        {action}
      </div>
    </section>
  )
}
