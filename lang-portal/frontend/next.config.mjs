import { withSentryConfig } from "@sentry/nextjs/config"

function normalizePathPrefix(path) {
  if (!path) {
    return ""
  }

  const trimmed = path.replace(/\/+$/, "")
  if (!trimmed || trimmed === "/") {
    return ""
  }

  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`
}

function trimTrailingSlashes(value) {
  return value.replace(/\/+$/, "")
}

function resolvePostHogProxyPath() {
  const explicitProxyPath = process.env.POSTHOG_PROXY_PATH
  if (explicitProxyPath) {
    return normalizePathPrefix(explicitProxyPath)
  }

  const publicHost = process.env.NEXT_PUBLIC_POSTHOG_HOST
  if (publicHost?.startsWith("/")) {
    return normalizePathPrefix(publicHost)
  }

  return ""
}

function resolvePostHogProxyTarget() {
  return trimTrailingSlashes(process.env.POSTHOG_PROXY_TARGET || "")
}

function getPostHogProxyConfig() {
  const proxyPath = resolvePostHogProxyPath()
  const proxyTarget = resolvePostHogProxyTarget()

  return {
    proxyPath,
    proxyTarget,
    enabled: Boolean(proxyPath && proxyTarget),
  }
}

function isPostHogProxyEnabled() {
  return getPostHogProxyConfig().enabled
}

function resolvePostHogAssetsHost(proxyTarget) {
  const explicitAssetsHost = process.env.POSTHOG_PROXY_ASSETS_HOST
  if (explicitAssetsHost) {
    return trimTrailingSlashes(explicitAssetsHost)
  }

  if (proxyTarget === "https://eu.i.posthog.com") {
    return "https://eu-assets.i.posthog.com"
  }
  if (proxyTarget === "https://us.i.posthog.com") {
    return "https://us-assets.i.posthog.com"
  }

  return proxyTarget
}

function getPostHogRewrites() {
  const { enabled, proxyPath, proxyTarget } = getPostHogProxyConfig()
  if (!enabled) {
    return []
  }

  const assetsHost = resolvePostHogAssetsHost(proxyTarget)
  return [
    {
      source: `${proxyPath}/static/:path*`,
      destination: `${assetsHost}/static/:path*`,
    },
    {
      source: `${proxyPath}/:path*`,
      destination: `${proxyTarget}/:path*`,
    },
  ]
}

const nextConfig = {
  skipProxyUrlNormalize: true,
  rewrites: async () => getPostHogRewrites(),
  output: "standalone",
  turbopack: {},
  productionBrowserSourceMaps: false,
  skipTrailingSlashRedirect: isPostHogProxyEnabled(),
  experimental: {
    parallelServerBuildTraces: true,
    parallelServerCompiles: true,
  },
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["require-in-the-middle"],
}

const isCiBuild = process.env.CI === "true"
const hasSentryAuthToken = Boolean(process.env.SENTRY_AUTH_TOKEN)
const shouldUploadSourcemaps = isCiBuild && hasSentryAuthToken

const sentryWebpackPluginOptions = {
  silent: !isCiBuild,
  org: "sorami",
  project: "lang-portal-frontend",
  dryRun: !shouldUploadSourcemaps,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: true,
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },
  errorHandler(error) {
    throw error
  },
  ...(process.env.SENTRY_RELEASE
    ? {
        release: {
          name: process.env.SENTRY_RELEASE,
        },
      }
    : {}),
}

export default process.env.NODE_ENV === "development"
  ? nextConfig
  : withSentryConfig(nextConfig, sentryWebpackPluginOptions)
