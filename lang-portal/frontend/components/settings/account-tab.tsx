"use client"

import { useStudySound } from "@/components/study/sound-toggle"
import { useState } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import {
  SubscriptionDetailsButton,
  useSubscription as useClerkSubscription,
} from "@clerk/nextjs/experimental"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowRight, LogOut } from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import { TrialAccess } from "@/components/pricing/trial-access"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { usePlan } from "@/hooks/api/usePlan"
import { useAccountProfile, useUpdateDisplayName } from "@/hooks/api/useUserSettings"
import styles from "./settings.module.css"

function DisplayName({ fallback }: { fallback: string }) {
  const profile = useAccountProfile()
  const play = useStudySound()
  const save = useUpdateDisplayName()
  const [draft, setDraft] = useState<string | null>(null)

  if (!profile.data) {
    return profile.isError || profile.isPaused ? (
      <p role="alert" className={styles.status}>
        Couldn’t load your display name.{" "}
        <button className="text-link" onClick={() => profile.refetch()}>
          Try again
        </button>
      </p>
    ) : (
      <p role="status" className={styles.status}>
        Loading your profile…
      </p>
    )
  }

  const saved = profile.data.user.display_name ?? ""
  const value = draft ?? (saved || fallback)
  const length = Array.from(value.trim()).length
  const valid = length > 0 && length <= 100
  const changed = draft !== null && value.trim() !== saved

  return (
    <form
      className={styles.row}
      onSubmit={(event) => {
        event.preventDefault()
        if (changed && valid && !save.isPending) {
          save.mutate(value, {
            onSuccess: () => {
              setDraft(null)
              play("saved")
            },
            onError: () => play("error"),
          })
        }
      }}
    >
      <div>
        <label htmlFor="display-name">Display name</label>
        <p>The name you see in Sorami.</p>
      </div>
      <div>
        <div className={styles.inline}>
          <input
            className={styles.input}
            required
            id="display-name"
            autoComplete="nickname"
            placeholder="Your name"
            value={value}
            disabled={save.isPending}
            aria-describedby="name-status"
            aria-invalid={changed && !valid}
            onChange={(event) => {
              setDraft(event.target.value)
              save.reset()
            }}
          />
          <button type="submit" className="action" disabled={!changed || !valid || save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
        <p id="name-status" role="status">
          {changed && !valid
            ? "Enter a name between 1 and 100 characters."
            : save.isPaused
              ? "Waiting for a connection…"
              : save.isError
                ? "Couldn’t save your name. Please try again."
                : save.isSuccess
                  ? "Name saved."
                  : null}
        </p>
      </div>
    </form>
  )
}

export function AccountTab() {
  const { user } = useUser()
  const { openUserProfile, signOut } = useClerk()
  const cache = useQueryClient()
  const [signingOut, setSigningOut] = useState(false)
  if (!user) return null

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut({ redirectUrl: "/" })
      cache.clear()
    } catch {
      toast.error("Couldn’t sign out. Please try again.")
      setSigningOut(false)
    }
  }

  return (
    <>
      <h2 className={styles.heading}>Your profile</h2>
      <DisplayName fallback={user.fullName ?? user.username ?? ""} />
      <div className={styles.row}>
        <div>
          <h3>Email addresses</h3>
          {user.emailAddresses.map((email) => (
            <p key={email.id}>
              {email.emailAddress}
              {email.id === user.primaryEmailAddressId && " · Primary"}
            </p>
          ))}
        </div>
        <button className={styles.link} onClick={() => openUserProfile()}>
          Manage email <ArrowRight aria-hidden />
        </button>
      </div>
      <h2 className={styles.heading}>Sign-in and security</h2>
      <div className={styles.row}>
        <div>
          <h3>Connected accounts</h3>
          {user.externalAccounts.length ? (
            user.externalAccounts.map((account) => (
              <p key={account.id}>
                <span className="capitalize">{account.provider}</span>
                {account.emailAddress && ` · ${account.emailAddress}`}
                {account.verification?.status === "verified" && " · Verified"}
              </p>
            ))
          ) : (
            <p>No accounts connected.</p>
          )}
        </div>
        <button className={styles.link} onClick={() => openUserProfile()}>
          {user.externalAccounts.length ? "Connect or disconnect" : "Connect an account"}{" "}
          <ArrowRight aria-hidden />
        </button>
      </div>
      <div className={styles.row}>
        <div>
          <h3>Password and verification</h3>
          <p>
            {user.twoFactorEnabled
              ? "Two-step verification is on."
              : "Manage your password and signed-in devices in Security."}
          </p>
        </div>
        <button
          className={styles.link}
          onClick={() => openUserProfile({ __experimental_startPath: "/security" })}
        >
          Manage security <ArrowRight aria-hidden />
        </button>
      </div>
      <div className={styles.row}>
        <h3>Current session</h3>
        <button className={styles.link} onClick={handleSignOut} disabled={signingOut}>
          {signingOut ? "Signing out…" : "Sign out"} <LogOut aria-hidden />
        </button>
      </div>
    </>
  )
}

export function BillingTab() {
  const { isPro, isBasic } = useSubscription()
  const access = usePlan()
  const trialActive = Boolean(access.data?.trial_ends_at)
  const { data, isLoading, error, revalidate } = useClerkSubscription()
  const plan = isPro ? "Pro" : isBasic ? "Basic" : "Free"
  const next = data?.nextPayment
  const subscription = data?.subscriptionItems.find((item) => !item.plan.isDefault && item.status !== "ended")
  const subscribed = Boolean(subscription || (!trialActive && (isPro || isBasic)))

  return (
    <>
      <h2 className={styles.heading}>Plan and billing</h2>
      <div className={styles.row}>
        <div>
          <h3>{plan} plan</h3>
          {isLoading && <p role="status">Loading billing details…</p>}
          {error && (
            <p role="alert">
              Couldn’t load billing details.{" "}
              <button className="text-link" onClick={() => revalidate()}>
                Try again
              </button>
            </p>
          )}
          {data?.activeAt && !trialActive && <p>Active since {data.activeAt.toLocaleDateString()}</p>}
        </div>
        <Link href="/pricing" className={styles.link}>
          {subscribed ? "Change plan" : "View plans"} <ArrowRight aria-hidden />
        </Link>
      </div>
      <TrialAccess billing />
      {(subscribed || data?.pastDueAt || (next && next.amount.amount > 0)) && (
        <div className={styles.row}>
          <div>
            <h3>
              {trialActive && subscription
                ? `${subscription.plan.name} subscription`
                : "Subscription details"}
            </h3>
            {data?.pastDueAt && (
              <p className={styles.error}>
                Payment overdue since {data.pastDueAt.toLocaleDateString()}. Check your payment method.
              </p>
            )}
            {next && (
              <p>
                Next payment of {next.amount.currency} {next.amount.amountFormatted} on{" "}
                {next.date.toLocaleDateString()}.
              </p>
            )}
            {(isPro || isBasic) && <p>Review payments or cancel your subscription in Clerk.</p>}
          </div>
          <SubscriptionDetailsButton for="user" onSubscriptionCancel={() => void revalidate()}>
            <button className={styles.link}>
              Manage subscription <ArrowRight aria-hidden />
            </button>
          </SubscriptionDetailsButton>
        </div>
      )}
      <p className={styles.status}>
        <Link className="text-link" href="/terms#commercial-transactions-act">
          Specified Commercial Transactions Act disclosure
        </Link>
      </p>
    </>
  )
}
