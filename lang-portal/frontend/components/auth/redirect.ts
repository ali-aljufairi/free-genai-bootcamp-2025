export function safeReturnPath(value: string | null, origin: string) {
  if (!value || value.trim() !== value || !/^(?:\/(?!\/)|https?:\/\/)/i.test(value)) return
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || url.username || url.password || value.includes("\\")) return
    const path = decodeURIComponent(url.pathname)
    if (/^\/(?:\/|(?:sign-in|sign-up|sso-callback|api|_next)(?:\/|$))/i.test(path)) return
    if (/\\|%2f|%5c/i.test(path) || /\p{Cc}/u.test(path)) return
    if (url.searchParams.has("_rsc")) url.searchParams.delete("_rsc")
    return url.pathname + url.search + url.hash
  } catch {
    return
  }
}

export const signInFallback = "/dashboard"
export const signUpFallback = "/onboarding"
