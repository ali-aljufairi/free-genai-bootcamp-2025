"use client"

import { useEffect, useState } from "react"
import { useAuth, useClerk } from "@clerk/nextjs"
import {
  CheckoutButton,
  SubscriptionDetailsButton,
  usePlans,
  useSubscription,
} from "@clerk/nextjs/experimental"
import { ArrowRight, Check, LoaderCircle, RefreshCw } from "lucide-react"
import Link from "next/link"
import { usePlan } from "@/hooks/api/usePlan"
import styles from "./pricing-comparison.module.css"

type Plan = ReturnType<typeof usePlans>["data"][number]
type Subscription = NonNullable<ReturnType<typeof useSubscription>["data"]>
type Period = "month" | "annual"

const featureLabels = new Map([
  ["Grammar Practice", "Grammar practice"],
  ["Sentence Constructor", "Sentence building"],
  ["Core Study feature", "Core study activities"],
  ["Word & Kanji Flash card", "Vocabulary and kanji flashcards"],
  ["New Features", "New features"],
  ["Companian Study limited", "Limited conversation practice"],
  ["All Basic Features", "Everything in Basic"],
  ["Unlimited Companion study", "Unlimited conversation practice"],
  ["Request Features", "Request new features"],
])

export function PlansUnavailable({ retry }: { retry?: () => void }) {
  return (
    <div className={styles.notice} role={retry ? "alert" : "status"}>
      <h2>{retry ? "We couldn’t load paid plans" : "No paid plans to show"}</h2>
      <p>
        {retry ? "Try again or " : "For help with a subscription, "}
        <a href="mailto:support@aljufairi.org">contact support</a>.
      </p>
      {retry ? (
        <button type="button" className={`action ${styles.action}`} onClick={retry}>
          Try again <RefreshCw size={17} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

function refreshPage() {
  window.location.reload()
}

function LoadingPlans() {
  const [timedOut, setTimedOut] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), 15000)
    return () => window.clearTimeout(timer)
  }, [])

  if (timedOut) return <PlansUnavailable retry={refreshPage} />

  return (
    <div className={styles.notice} role="status">
      <LoaderCircle className={styles.spinner} size={30} aria-hidden="true" />
      <p>Loading plans…</p>
    </div>
  )
}

function PlanPrice({ plan, period }: { plan: Plan; period: Period }) {
  const annual = period === "annual" ? plan.annualFee : null
  const price = annual ?? plan.fee
  const yearlyCost = plan.fee.amount * 12
  const savings =
    annual && annual.currency === plan.fee.currency && yearlyCost > 0
      ? Math.floor(((yearlyCost - annual.amount) * 100) / yearlyCost)
      : 0

  return (
    <>
      <p className={styles.price}>
        <strong>
          {price.currencySymbol}
          {price.amountFormatted}
        </strong>
        <span>
          {price.currency} {plan.isRecurring ? (annual ? "/ year" : "/ month") : null}
        </span>
      </p>
      {savings > 0 ? <p className={styles.offer}>Save {savings}% compared with monthly billing</p> : null}
    </>
  )
}

function PlanAction({
  plan,
  period,
  subscription,
  trialActive,
  refresh,
}: {
  plan: Plan
  period: Period
  subscription: Subscription | null
  trialActive: boolean
  refresh: () => void
}) {
  const existing = subscription?.subscriptionItems.find(
    (item) =>
      item.plan.id === plan.id && (item.planPeriod === period || plan.isDefault) && item.status !== "ended",
  )

  if (existing?.status === "active") {
    return (
      <Link href="/study" className={styles.current}>
        Continue studying <ArrowRight size={19} aria-hidden="true" />
      </Link>
    )
  }
  if (existing?.status === "upcoming") return <p className={styles.current}>Scheduled plan</p>
  if (plan.isDefault || subscription?.status === "past_due") return null

  return (
    <CheckoutButton
      for="user"
      planId={plan.id}
      planPeriod={period}
      onSubscriptionComplete={refresh}
      newSubscriptionRedirectUrl="/study"
    >
      <button type="button" className={`action ${styles.action}`}>
        {trialActive ? "Subscribe to" : "Choose"} {plan.name} <ArrowRight size={20} aria-hidden="true" />
      </button>
    </CheckoutButton>
  )
}

type SubscriptionItem = Subscription["subscriptionItems"][number]

function CurrentPlan({
  item,
  refresh,
  trialActive,
}: {
  item: SubscriptionItem
  refresh: () => void
  trialActive: boolean
}) {
  let status = trialActive ? "Current subscription" : "Current plan"
  if (item.status === "past_due") status = "Payment past due"
  else if (item.canceledAt) status = "Ends after this billing period"
  else if (item.isFreeTrial) status = "Subscription trial in progress"

  return (
    <div className={styles.account}>
      <p>
        <strong>{item.plan.name}</strong> · {status}
      </p>
      {!item.plan.isDefault ? (
        <SubscriptionDetailsButton for="user" onSubscriptionCancel={refresh}>
          <button type="button">
            Manage subscription <ArrowRight size={18} aria-hidden="true" />
          </button>
        </SubscriptionDetailsButton>
      ) : null}
    </div>
  )
}

function AvailablePlans() {
  const { isLoaded, isSignedIn } = useAuth()
  const access = usePlan()
  const plans = usePlans({ for: "user", infinite: true })
  const subscription = useSubscription({ for: "user", enabled: Boolean(isSignedIn) })
  const [selection, setSelection] = useState<Period | null>(null)

  if (plans.error || (isSignedIn && subscription.error)) {
    return <PlansUnavailable retry={refreshPage} />
  }
  if (!isLoaded || plans.isLoading || (isSignedIn && subscription.isLoading)) return <LoadingPlans />

  const visible = plans.data.filter((plan) => plan.publiclyVisible && plan.forPayerType === "user")
  const account = isSignedIn ? subscription.data : null
  const current =
    account?.subscriptionItems.find((item) => item.status === "past_due") ??
    account?.subscriptionItems.find((item) => item.status === "active" && !item.plan.isDefault) ??
    account?.subscriptionItems.find((item) => item.status === "active")
  const trialActive = Boolean(access.data?.trial_ends_at)
  const summary =
    current && !(trialActive && current.plan.isDefault) ? (
      <CurrentPlan item={current} refresh={subscription.revalidate} trialActive={trialActive} />
    ) : null
  if (!visible.length)
    return (
      <>
        {summary}
        <PlansUnavailable />
      </>
    )
  if (account === undefined) return <LoadingPlans />

  const hasAnnual = visible.some((plan) => plan.annualFee)
  const period = hasAnnual ? (selection ?? current?.planPeriod ?? "month") : "month"
  const offers = visible.filter((plan) => period === "month" || plan.annualFee || plan.isDefault)

  return (
    <>
      {summary}
      <div className={styles.heading}>
        <h2>
          {trialActive ? "Optional subscriptions" : visible.length > 1 ? "Compare plans" : "Available plan"}
        </h2>
        {hasAnnual ? (
          <div role="group" aria-label="Billing period" className={styles.switcher}>
            <button type="button" aria-pressed={period === "month"} onClick={() => setSelection("month")}>
              Monthly
            </button>
            <button type="button" aria-pressed={period === "annual"} onClick={() => setSelection("annual")}>
              Yearly
            </button>
          </div>
        ) : null}
      </div>

      <div className={styles.plans}>
        {offers.map((plan) => (
          <article key={plan.id} className={styles.plan}>
            <h3>{plan.name}</h3>
            <PlanPrice plan={plan} period={period} />
            {account?.eligibleForFreeTrial &&
            plan.freeTrialEnabled &&
            plan.freeTrialDays &&
            plan.freeTrialDays > 0 ? (
              <p className={styles.offer}>{plan.freeTrialDays}-day free trial</p>
            ) : null}
            {plan.description ? <p className={styles.description}>{plan.description}</p> : null}
            {plan.features.length ? (
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature.id}>
                    <Check size={19} strokeWidth={2.5} aria-hidden="true" />
                    {featureLabels.get(feature.name) ?? feature.name}
                  </li>
                ))}
              </ul>
            ) : null}
            {isSignedIn && !(trialActive && plan.isDefault) ? (
              <PlanAction
                plan={plan}
                period={period}
                subscription={account}
                trialActive={trialActive}
                refresh={subscription.revalidate}
              />
            ) : null}
          </article>
        ))}
      </div>

      {plans.hasNextPage ? (
        <button type="button" className={styles.more} disabled={plans.isFetching} onClick={plans.fetchNext}>
          {plans.isFetching ? "Loading…" : "Show more plans"}
        </button>
      ) : null}

      {!isSignedIn ? (
        <Link className={`action ${styles.action}`} href="/sign-in?redirect_url=%2Fpricing">
          Sign in to choose a plan <ArrowRight size={20} aria-hidden="true" />
        </Link>
      ) : null}
    </>
  )
}

export function PricingComparison() {
  const clerk = useClerk()

  if (clerk.status === "error" || clerk.status === "degraded") return <PlansUnavailable retry={refreshPage} />
  if (!clerk.loaded) return <LoadingPlans />
  return <AvailablePlans />
}
