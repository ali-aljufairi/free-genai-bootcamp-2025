import { readFileSync } from "node:fs"

// Accept only the deployed build's public chunks and fonts. Never request a
// document, a source map or an arbitrary URL supplied through standard input.
const asset =
  /^\.next\/static\/(?:chunks\/[\w~-]{8,}\.(?:js|css)|media\/[\w~-]+(?:\.[\w~-]+)*\.[\w~-]{8,}\.woff2)$/

export async function warmAssets(input, request = fetch) {
  const files = [...new Set(input.trim().split(/\r?\n/))]
  if (files.length > 512 || files.some((path) => !asset.test(path))) {
    throw new Error("Expected a list of public Next.js build assets")
  }

  async function check(file) {
    const response = await request("https://sorami.aljufairi.org/_next/" + file.slice(".next/".length), {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    })
    const headers = response.headers
    const cache = headers.get("cache-control")?.toLowerCase().split(/,\s*/) ?? []
    if (
      response.status !== 200 ||
      headers.has("set-cookie") ||
      !cache.includes("public") ||
      !cache.includes("immutable") ||
      cache.some((v) => ["private", "no-cache", "no-store"].includes(v))
    ) {
      await response.body?.cancel()
      throw new Error("Asset did not return a public immutable response")
    }
    await response.arrayBuffer()
    return headers.get("cf-cache-status")
  }

  let hit = 0
  let warmed = 0
  const queue = files.values()
  async function worker() {
    for (const file of queue) {
      const status = await check(file)
      if (status === "HIT") hit++
      else if (["MISS", "EXPIRED", "REVALIDATED"].includes(status) && (await check(file)) === "HIT") warmed++
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  return { total: files.length, hit, warmed, unconfirmed: files.length - hit - warmed }
}

if (import.meta.main) {
  const result = await warmAssets(readFileSync(0, "utf8"))
  console.log(result)
  if (result.unconfirmed) process.exitCode = 1
}
