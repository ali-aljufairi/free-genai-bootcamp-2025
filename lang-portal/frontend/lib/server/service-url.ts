import "server-only"

type Service = "langportal" | "agent" | "writing"

export function encodeServicePath(segments: string[]) {
  if (
    !segments.length ||
    segments.some((segment) => !segment || segment === "." || segment === ".." || /[/\\%?#]/.test(segment))
  )
    return null
  return segments.map(encodeURIComponent).join("/")
}

export function serviceUrl(service: Service, path: string): URL {
  const base = {
    langportal: process.env.GO_BACKEND_URL,
    agent: process.env.AGENT_SERVICE_URL || "http://localhost:8002",
    writing: process.env.WRITING_SERVICE_URL || "http://localhost:8001",
  }[service]
  if (!base) throw new Error("Missing required environment variables")

  const configured = new URL(base)
  if (
    !["http:", "https:"].includes(configured.protocol) ||
    configured.username ||
    configured.password ||
    configured.search ||
    configured.hash
  ) {
    throw new Error("Invalid service URL")
  }

  const prefix = configured.pathname.replace(/\/+$/, "")
  const target = new URL(configured.origin + prefix + path)
  if (
    target.origin !== configured.origin ||
    !target.pathname.startsWith(`${prefix}/api/${service}/`) ||
    target.hash
  ) {
    throw new Error("Invalid service path")
  }
  return target
}
