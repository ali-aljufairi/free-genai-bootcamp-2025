import assert from "node:assert/strict"
import test from "node:test"
import { documentLoad, pageTimings, pageLabel } from "../lib/page-performance.ts"

test("document timing distinguishes reused prefetches and reloads using fixed labels", () => {
  assert.equal(documentLoad({ type: "navigate", deliveryType: "navigational-prefetch" }), "prefetch")
  assert.equal(documentLoad({ type: "navigate" }), "navigate")
  assert.equal(documentLoad({ type: "reload" }), "reload")
  assert.equal(documentLoad({ type: "back_forward" }), "history")
  assert.equal(documentLoad({ type: "private", deliveryType: "private" }), "unknown")
  assert.equal(documentLoad(), "unknown")
})

test("performance labels never expose unknown paths, query values, or learner IDs", () => {
  assert.equal(pageLabel("/dashboard/learning"), "/dashboard/learning")
  assert.equal(pageLabel("/study/chat/session-private"), "/study/chat/[id]")
  assert.equal(pageLabel("/grammar/42"), "/grammar/[id]")
  assert.equal(pageLabel("/learn/jlpt-n1"), "/learn/[course]")
  assert.equal(pageLabel("/sign-in/factor-one"), "/auth")
  for (const path of [
    "/study/unlisted/private",
    "/groups?name=private",
    "/learner/private",
    "/settings/private",
  ]) {
    assert.equal(pageLabel(path), "/other")
  }
})

test("count one foreground sample per visit and ignore stale or cancelled transitions", () => {
  const timing = pageTimings()
  timing.start("/learn", 0, "pageload")
  assert.deepEqual(timing.finish("/learn", 600), {
    ms: 600,
    attributes: { kind: "pageload", page: "/learn", over_budget: false },
  })
  assert.equal(timing.finish("/learn", 700), undefined)
  timing.start("/dashboard", 700, "navigation")
  timing.start("/study/agent/private", 710, "navigation")
  assert.equal(timing.finish("/dashboard", 760), undefined)
  assert.deepEqual(timing.finish("/study/agent/private", 1311), {
    ms: 601,
    attributes: { kind: "navigation", page: "/study/agent/[id]", over_budget: true },
  })
  timing.start("/pricing", 1570, "navigation")
  timing.cancel()
  assert.equal(timing.finish("/pricing", 1680), undefined)
})

test("startup milestones measure the original foreground document only, even after data is ready", () => {
  const timing = pageTimings()
  const path = "/study/chat/private-id"
  timing.start(path, 0, "pageload")
  assert.deepEqual(timing.milestone(path, "shell_mounted", 410.4), { ms: 410, page: "/study/chat/[id]" })
  assert.equal(timing.milestone(path, "shell_mounted", 480), undefined)
  timing.finish(path, 510)
  assert.equal(timing.milestone(path, "chat_input_ready", 550).ms, 550)
  assert.equal(timing.milestone(path, "session_ready", 760).ms, 760)
  timing.start("/study", 800, "navigation")
  assert.equal(timing.milestone("/study", "chat_input_ready", 840), undefined)
  const hidden = pageTimings()
  hidden.start(path, 0, "pageload")
  hidden.cancel()
  assert.equal(hidden.milestone(path, "shell_mounted", 190), undefined)
})

test("the regional cache check fetches each public asset anonymously and verifies misses", async () => {
  const { warmAssets } = await import("../scripts/warm-public-assets.mjs")
  const paths = [
    ".next/static/chunks/abcde12345.js",
    ".next/static/chunks/style1234.css",
    ".next/static/media/demo.s.p.12345678.woff2",
  ]
  const seen = []
  const result = await warmAssets([...paths, paths[0]].join("\n"), async (url, options) => {
    assert.equal(options.credentials, "omit")
    assert.equal(options.redirect, "error")
    assert.equal(options.headers, undefined)
    assert.ok(paths.some((path) => url === "https://sorami.aljufairi.org/_next/" + path.slice(6)))
    const first = !seen.includes(url)
    seen.push(url)
    return new Response("asset", {
      headers: {
        "cache-control": "public, max-age=31536000, immutable",
        "cf-cache-status": url.endsWith(".css") ? "BYPASS" : url.endsWith(".js") && first ? "MISS" : "HIT",
      },
    })
  })
  assert.deepEqual(result, { total: 3, hit: 1, warmed: 1, unconfirmed: 1 })
  assert.equal(seen.length, 4)
})

test("the cache check rejects private paths, redirects, cookies and mutable assets", async () => {
  const { warmAssets } = await import("../scripts/warm-public-assets.mjs")
  const path = ".next/static/chunks/abcde12345.js"
  let calls = 0
  for (const invalid of [
    "",
    "/dashboard",
    "/api/langportal/users/me",
    path + ".map",
    path + "?private",
    ".next/static/chunks/../../secret.js",
    "https://example.test/bundle.js",
  ]) {
    await assert.rejects(
      warmAssets(invalid, () => calls++),
      /Expected a list/,
    )
  }
  assert.equal(calls, 0)
  for (const [status, headers] of [
    [302, {}],
    [200, { "cache-control": "private, no-store" }],
    [200, { "cache-control": "public, immutable", "set-cookie": "test=fixture" }],
    [200, { "cache-control": "public" }],
  ]) {
    await assert.rejects(
      warmAssets(path, async () => new Response(null, { status, headers })),
      /public immutable/,
    )
  }
})
