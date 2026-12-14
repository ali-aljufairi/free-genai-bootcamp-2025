"use client"

import {
  AuthenticateWithRedirectCallback,
  ClerkFailed,
  ClerkLoaded,
  ClerkLoading,
  SignIn,
  SignUp,
  useClerk,
} from "@clerk/nextjs"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { LoaderCircle } from "lucide-react"
import { siteOrigin } from "@/lib/site"
import { safeReturnPath, signInFallback, signUpFallback } from "./redirect"
import styles from "./auth.module.css"

export type AuthMode = "sign-in" | "sign-up" | "sso-callback"

function Loading() {
  return (
    <div className={styles.loading} role="status">
      <LoaderCircle aria-hidden size={22} className="motion-safe:animate-spin" />
      Connecting securely…
    </div>
  )
}

export function AuthPanel({ mode }: { mode: AuthMode }) {
  const pathname = usePathname()
  const requested = useSearchParams().get("redirect_url")
  const { loaded } = useClerk()
  const origin = loaded && typeof window !== "undefined" ? window.location.origin : siteOrigin
  const destination = safeReturnPath(requested, origin)
  const query = destination ? `?redirect_url=${encodeURIComponent(destination)}` : ""
  const signInUrl = `/sign-in${query}`
  const signUpUrl = `/sign-up${query}`
  const signInRedirect = requested === null ? undefined : (destination ?? signInFallback)
  const signUpRedirect = requested === null ? undefined : (destination ?? signUpFallback)

  return (
    <>
      {mode !== "sso-callback" && (
        <nav aria-label="Account access" className={styles.modes}>
          <Link href={signInUrl} aria-current={mode === "sign-in" ? "page" : undefined}>
            Sign in
          </Link>
          <Link href={signUpUrl} aria-current={mode === "sign-up" ? "page" : undefined}>
            Sign up
          </Link>
        </nav>
      )}
      <ClerkLoading>
        <Loading />
      </ClerkLoading>
      <ClerkFailed>
        <div role="alert" className={styles.callback}>
          <h2>We couldn’t load your sign-in options.</h2>
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </ClerkFailed>
      <ClerkLoaded>
        {mode === "sso-callback" ? (
          <div className={styles.callback}>
            <AuthenticateWithRedirectCallback
              signInUrl={signInUrl}
              signUpUrl={signUpUrl}
              signInFallbackRedirectUrl={signInFallback}
              signUpFallbackRedirectUrl={signUpFallback}
              signInForceRedirectUrl={signInRedirect}
              signUpForceRedirectUrl={signUpRedirect}
            />
            <h2 role="status">Completing sign-in…</h2>
            <div id="clerk-captcha" />
            <Link href={signInUrl}>Return to sign in</Link>
          </div>
        ) : (
          <div className={styles.widget} data-start={pathname === `/${mode}`}>
            {mode === "sign-in" ? (
              <SignIn
                routing="path"
                path="/sign-in"
                signUpUrl={signUpUrl}
                fallbackRedirectUrl={signInFallback}
                forceRedirectUrl={signInRedirect}
                signUpFallbackRedirectUrl={signUpFallback}
                signUpForceRedirectUrl={signUpRedirect}
                fallback={<Loading />}
              />
            ) : (
              <SignUp
                routing="path"
                path="/sign-up"
                signInUrl={signInUrl}
                fallbackRedirectUrl={signUpFallback}
                forceRedirectUrl={signUpRedirect}
                signInFallbackRedirectUrl={signInFallback}
                signInForceRedirectUrl={signInRedirect}
                fallback={<Loading />}
              />
            )}
          </div>
        )}
      </ClerkLoaded>
    </>
  )
}
