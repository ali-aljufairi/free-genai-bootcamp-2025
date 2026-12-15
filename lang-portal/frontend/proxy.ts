import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { startupScope } from "@/lib/startup-scope"

const isPublicRoute = createRouteMatcher([
  "/",
  "/learn",
  "/learn/(.*)",
  "/study",
  "/pricing",
  "/terms",
  "/privacy",
  "/business-info",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback",
  "/health",
  // Media servers sync clips here with a learner's link token; the API checks it.
  "/api/media-clips/sync",
  "/api/media-clips/transcribe",
])
const isAccount = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/sso-callback"])

function normalizePathPrefix(path: string | undefined): string {
  if (!path) {
    return ""
  }

  const trimmed = path.replace(/\/+$/, "")
  if (!trimmed || trimmed === "/") {
    return ""
  }

  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`
}

function trimTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, "")
}

function toCspSource(value: string | undefined): string | null {
  if (!value) {
    return null
  }

  const trimmed = trimTrailingSlashes(value.trim())
  if (!trimmed || trimmed.startsWith("/")) {
    return null
  }

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("ws://") ||
    trimmed.startsWith("wss://")
  ) {
    return trimmed
  }

  return `https://${trimmed}`
}

function toCspOrigin(value: string | undefined): string | null {
  if (!value) {
    return null
  }

  try {
    return new URL(value.trim()).origin
  } catch {
    return null
  }
}

function toWebSocketSource(source: string): string | null {
  if (source.startsWith("https://")) {
    return `wss://${source.slice("https://".length)}`
  }

  if (source.startsWith("http://")) {
    return `ws://${source.slice("http://".length)}`
  }

  return null
}

function uniqueSources(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))]
}

function getAllowedHttpsSources(): string[] {
  return uniqueSources([
    toCspSource(process.env["NEXT_PUBLIC_APP_URL"]),
    toCspSource(process.env["APP_DOMAIN"] || "*.sorami.aljufairi.org"),
    toCspSource(process.env["CLOUDFRONT_DOMAIN"] || "*.cloudfront.net"),
    toCspSource(process.env["CLERK_DOMAIN"] || "*.clerk.accounts.dev"),
    toCspSource(process.env["NEXT_PUBLIC_POSTHOG_HOST"]),
    toCspSource(process.env["NEXT_PUBLIC_POSTHOG_UI_HOST"]),
    "https://api.vapi.ai",
    "https://*.daily.co",
  ])
}

// Clips play from each learner's own Jellyfin server, whatever its address, so
// video and posters may load from any https origin. Scripts and connections stay
// on the fixed list.
function getClipMediaSources(): string[] {
  return ["https:"]
}

// YouTube moments play in YouTube's privacy-enhanced embed, which is the only
// outside frame the study pages load.
function getClipFrameSources(): string[] {
  return ["https://www.youtube-nocookie.com"]
}

function getAdditionalConnectHttpsSources(): string[] {
  return uniqueSources([
    toCspOrigin(process.env["SENTRY_DSN"]),
    toCspOrigin(process.env["NEXT_PUBLIC_SENTRY_DSN"]),
  ])
}

function getPostHogProxyPath(): string {
  const explicitProxyPath = process.env["POSTHOG_PROXY_PATH"]
  if (explicitProxyPath) {
    return normalizePathPrefix(explicitProxyPath)
  }

  const publicHost = process.env["NEXT_PUBLIC_POSTHOG_HOST"]
  if (publicHost?.startsWith("/")) {
    return normalizePathPrefix(publicHost)
  }

  return ""
}

function isPostHogProxyRequest(pathname: string, proxyPath: string): boolean {
  if (!proxyPath) {
    return false
  }

  return pathname === proxyPath || pathname.startsWith(`${proxyPath}/`)
}

export default clerkMiddleware(
  async (auth, req) => {
    const posthogProxyPath = getPostHogProxyPath()

    if (req.nextUrl.pathname === "/home") {
      return NextResponse.redirect(new URL("/", req.url))
    }

    if (
      req.nextUrl.pathname.length > 1 &&
      req.nextUrl.pathname.endsWith("/") &&
      !isPostHogProxyRequest(req.nextUrl.pathname, posthogProxyPath)
    ) {
      const redirectUrl = req.nextUrl.clone()
      redirectUrl.pathname = req.nextUrl.pathname.replace(/\/+$/, "") || "/"
      return NextResponse.redirect(redirectUrl, 308)
    }

    const protectedPage =
      !isPostHogProxyRequest(req.nextUrl.pathname, posthogProxyPath) && !isPublicRoute(req)
    let signedIn = false
    if (protectedPage || req.nextUrl.pathname === "/study") {
      const { userId } = await auth()
      signedIn = !!userId
      if (protectedPage && !userId) {
        if (req.nextUrl.pathname.startsWith("/api/")) {
          return NextResponse.json({ error: "Sign in required" }, { status: 401 })
        }
        const login = new URL("/sign-in", req.url)
        const destination = req.nextUrl.clone()
        destination.searchParams.delete("_rsc")
        login.searchParams.set("redirect_url", destination.pathname + destination.search)
        return NextResponse.redirect(login)
      }
    }

    const incoming = new Headers(req.headers)
    incoming.delete("x-sorami-start")
    const scope = signedIn && startupScope(req.nextUrl.pathname, req.method, req.headers)
    if (scope) incoming.set("x-sorami-start", scope)
    const response = NextResponse.next({ request: { headers: incoming } })
    if (!isPublicRoute(req) || isAccount(req)) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow")
    }
    if (signedIn || !isPublicRoute(req) || isAccount(req)) {
      response.headers.set("Cache-Control", "private, no-store")
    }
    response.headers.set("X-Content-Type-Options", "nosniff")
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")

    return response
  },
  () => {
    const isProduction = process.env["NODE_ENV"] === "production"
    const allowedHttpsSources = getAllowedHttpsSources()
    const clipSources = getClipMediaSources()
    const frameSources = getClipFrameSources()
    const connectHttpsSources = uniqueSources([...allowedHttpsSources, ...getAdditionalConnectHttpsSources()])
    const allowedWssSources = uniqueSources(allowedHttpsSources.map(toWebSocketSource))
    const devHttpSources = isProduction ? [] : ["http://localhost:*", "http://127.0.0.1:*"]
    const devWsSources = isProduction ? [] : ["ws://localhost:*", "ws://127.0.0.1:*"]

    return {
      contentSecurityPolicy: {
        strict: true,
        directives: {
          "script-src": uniqueSources([
            "https://metrics.aljufairi.org",
            "https://challenges.cloudflare.com",
            ...allowedHttpsSources,
            "blob:",
          ]),
          "style-src": allowedHttpsSources,
          "img-src": uniqueSources([...allowedHttpsSources, ...clipSources, "data:", "blob:"]),
          "font-src": uniqueSources(["self", ...allowedHttpsSources, "data:"]),
          "connect-src": uniqueSources([
            "https://metrics.aljufairi.org",
            ...connectHttpsSources,
            ...allowedWssSources,
            ...devHttpSources,
            ...devWsSources,
          ]),
          "frame-src": uniqueSources([...allowedHttpsSources, ...frameSources, "blob:", "data:", "about:"]),
          "media-src": uniqueSources(["self", ...allowedHttpsSources, ...clipSources, "blob:", "data:"]),
          "object-src": ["none"],
          "base-uri": ["self"],
          "form-action": allowedHttpsSources,
        },
      },
    }
  },
)

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
}
