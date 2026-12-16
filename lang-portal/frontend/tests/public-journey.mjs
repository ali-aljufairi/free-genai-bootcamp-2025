import { chromium, expect } from "@playwright/test"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { lessons } from "../lib/intro-lessons.ts"

let server, browser, base
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const shots = process.env.SORAMI_TEST_SCREENSHOTS
const fixture = "pk_live_" + Buffer.from("clerk.sorami.example$").toString("base64")
before(async () => {
  const portFinder = createServer().listen(0, "127.0.0.1")
  await once(portFinder, "listening")
  const { port } = portFinder.address()
  await new Promise((resolve) => portFinder.close(resolve))
  base = "http://127.0.0.1:" + port
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: fixture,
        CLERK_SECRET_KEY: "sk_live_fixture_placeholder",
        SENTRY_AUTH_TOKEN: "",
        SENTRY_DSN: "",
        NEXT_PUBLIC_SENTRY_DSN: "",
        NEXT_PUBLIC_POSTHOG_KEY: "",
        OPENAI_API_KEY: "",
        GROQ_API_KEY: "",
      },
      stdio: "ignore",
    },
  )
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Next exited early. Build the frontend first.")
    if (
      await fetch(base + "/health", { redirect: "manual", signal: AbortSignal.timeout(5000) }).then(
        (r) => r.ok,
        () => false,
      )
    )
      break
    await delay(100)
  }
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
})
after(async () => {
  try {
    await browser?.close()
  } finally {
    server?.kill("SIGTERM")
  }
})

const byButton = (page, name) => page.getByRole("button", { name, exact: true })
const byLink = (page, name) => page.getByRole("link", { name, exact: true })
async function withPage(width, check) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 640 : 840 },
    reducedMotion: "reduce",
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on("pageerror", (e) => {
    if (!/Clerk.*(load|script)|failed_to_load_clerk_js/i.test(e.message)) errors.push(e.message.slice(0, 220))
  })
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.origin === base && !url.pathname.startsWith("/ingest/")) return route.continue()
    return route.abort()
  })
  try {
    await check(page)
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}
async function checkLayout(page, name) {
  await page.evaluate(() => document.fonts.ready)
  if (shots)
    await page.screenshot({
      path: resolve(shots, "sorami-" + page.viewportSize().width + "-" + name + ".png"),
    })
  const problems = await page.evaluate(() => {
    const result = []
    // next/font adds a metric-matching "<name> Fallback" face whose only source is local(Arial).
    // It errors wherever Arial isn't installed (such as CI runners), which is harmless, so only
    // report faces that load a real font file.
    for (const face of document.fonts) {
      if (face.status === "error" && !face.family.replace(/["']/g, "").endsWith(" Fallback"))
        result.push("Blocked font: " + face.family)
    }
    for (const el of [
      document.documentElement,
      document.querySelector("header"),
      document.querySelector("main"),
    ]) {
      if (!el || el.scrollWidth > el.clientWidth + 1) result.push((el?.tagName || "missing") + " overflow")
    }
    if (document.documentElement.scrollHeight > innerHeight + 1) result.push("Page scrolls")
    if (Array.from(document.images).some((img) => img.complete && !img.naturalWidth))
      result.push("Broken image")
    return result
  })
  assert.deepEqual(problems, [], name)
}

test("public HTML, canonical links, metadata, audio and private route boundaries", async () => {
  const get = (path) => fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(5000) })
  const map = await (await get("/sitemap.xml")).text()
  assert.match(await (await get("/robots.txt")).text(), /Sitemap: https?:\/\/.+\/sitemap.xml/)
  for (const path of [
    "/",
    "/learn",
    "/study",
    "/pricing",
    "/business-info",
    "/privacy",
    "/terms",
    ...lessons.map((l) => "/learn/" + l.slug),
  ]) {
    const response = await get(path)
    assert.equal(response.status, 200, path)
    const html = await response.text()
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert.ok(canonical, path)
    assert.equal(new URL(canonical).pathname, path)
    assert.ok(map.includes("<loc>" + new URL(canonical).href + "</loc>"), path)
    assert.match(html, /<meta name="description"/)
    assert.match(html, /<meta property="og:image"/)
    assert.match(response.headers.get("content-security-policy") ?? "", /nonce-/)
    const lesson = lessons.find((l) => path === "/learn/" + l.slug)
    if (lesson) {
      for (const [i, word] of lesson.words.entries()) {
        assert.ok(html.includes(word[3]), path)
        const clip = await get("/lessons/" + lesson.slug + "-" + i + ".mp3")
        assert.equal(clip.status, 200)
        assert.match(clip.headers.get("content-type"), /audio\/mpeg/)
        assert.ok((await clip.arrayBuffer()).byteLength > 1000)
      }
    }
  }
  for (const path of ["/dashboard", "/onboarding", "/study/words?course=2", "/settings"]) {
    const response = await get(path)
    assert.equal(response.status, 307, path)
    const target = new URL(response.headers.get("location"), base)
    assert.equal(target.pathname, "/sign-in")
    assert.equal(target.searchParams.get("redirect_url"), path)
  }
  const untrusted = await fetch(base + "/study/chat/test-session", {
    headers: { "x-sorami-start": "shell" },
    redirect: "manual",
  })
  assert.equal(untrusted.status, 307)
  assert.equal(new URL(untrusted.headers.get("location"), base).pathname, "/sign-in")
  const transition = await get("/study/words?course=2&_rsc=transition&group=3&group=4")
  assert.equal(transition.status, 307)
  const login = new URL(transition.headers.get("location"), base)
  assert.equal(login.searchParams.get("redirect_url"), "/study/words?course=2&group=3&group=4")
  for (const path of [
    "/api/generate-image",
    "/api/chat",
    "/api/langportal/users/me",
    "/api/subscription/cancel",
  ]) {
    assert.equal((await get(path)).status, 401, path)
  }
  assert.equal((await get("/learn/missing")).status, 404)
  for (const path of ["/favicon.ico", "/logo.svg", "/apple-touch-icon.png", "/sorami-social.png"])
    assert.equal((await get(path)).status, 200)
})

test("each introductory word has a distinct, audible recording", () =>
  withPage(390, async (page) => {
    await page.goto(base + "/learn")
    const paths = lessons.flatMap(({ slug, words }) =>
      words.map((_, index) => "/lessons/" + slug + "-" + index + ".mp3"),
    )
    const recordings = await page.evaluate(async (paths) => {
      const context = new OfflineAudioContext(1, 24000, 24000)
      return Promise.all(
        paths.map(async (path) => {
          const response = await fetch(path)
          const audio = await context.decodeAudioData(await response.arrayBuffer())
          const samples = audio.getChannelData(0)
          const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
          const hash = await crypto.subtle.digest("SHA-256", samples)
          return { path, duration: audio.duration, peak, hash: new Uint8Array(hash).join() }
        }),
      )
    }, paths)
    for (const { path, duration, peak } of recordings) {
      assert.ok(duration > 0.3 && duration < 2, path)
      assert.ok(peak > 0.1 && peak < 1, path)
    }
    assert.equal(new Set(recordings.map(({ hash }) => hash)).size, paths.length)
  }))

test("switching words interrupts the first pronunciation", () =>
  withPage(390, async (page) => {
    await page.goto(base + "/learn/jlpt-n4")
    const clips = page.locator("audio")
    const first = clips.first()
    await first.evaluate((clip) => {
      clip.playbackRate = 0.25
    })
    await byButton(page, "Hear 約束").press("Enter")
    await expect(byButton(page, "Pause 約束")).toBeVisible()
    await byButton(page, "Hear 準備").click()
    await expect(byButton(page, "Hear 約束")).toBeVisible()
    await expect(first).toHaveJSProperty("paused", true)
    await expect(first).toHaveJSProperty("ended", false)
    await expect(clips.nth(1)).toHaveJSProperty("ended", true)
  }))

for (const width of [1366, 390, 320]) {
  test("home, level selector, audio and navigation at " + width, () =>
    withPage(width, async (page) => {
      await page.goto(base + "/")
      await expect(page.locator("h1")).toContainText("Japanese")
      await checkLayout(page, "home")
      await byButton(page, "JLPT N2").click()
      await expect(byLink(page, "Try JLPT N2")).toHaveAttribute("href", "/learn/jlpt-n2")
      const speaker = byButton(page, "Hear 傾向")
      await expect(speaker).toHaveText("AI voice")
      await expect(speaker).toHaveAccessibleDescription("AI-generated pronunciation")
      await speaker.click()
      await expect.poll(() => page.locator("audio").evaluate((el) => el.currentTime)).toBeGreaterThan(0)
      await byLink(page, "Try JLPT N2").click()
      await expect(page.locator("h1")).toHaveText("Reading the news")
      await checkLayout(page, "lesson-n2")
      await byLink(page, "All lessons").click()
      await expect(page.locator("main a[href^='/learn/']")).toHaveCount(6)
      await expect(
        page.getByText("Free lesson results don’t count toward saved study history."),
      ).toBeVisible()
      await checkLayout(page, "learn")
      if (width < 640) {
        const dock = page.getByRole("navigation", { name: "Main navigation" })
        await expect(dock.getByRole("link")).toHaveText(["Home", "Lessons", "Study", "Pricing"])
        await expect(dock.getByRole("link", { name: "Lessons" })).toHaveAttribute("aria-current", "page")
        await expect(byButton(page, "Open navigation")).toHaveCount(0)
        const bounds = await dock.boundingBox()
        assert.ok(Math.abs(bounds.y + bounds.height - page.viewportSize().height) < 1)
      }
      await byButton(page, "Switch light or dark theme").click()
      await expect(page.locator("html")).toHaveClass(/dark/)
      await checkLayout(page, "dark")
      await page.keyboard.press("Control+k")
      await page.getByRole("combobox").fill("Study tools")
      await page.keyboard.press("Enter")
      await expect(page.locator("[data-study-type]")).toHaveCount(10)
      await checkLayout(page, "study")
    }),
  )

  test("guided tour, skip and replay at " + width, () =>
    withPage(width, async (page) => {
      await page.goto(base + "/")
      await byLink(page, "Take a tour").click()
      await byLink(page, "Skip tour").click()
      await expect(page.getByRole("complementary", { name: "Guided tour" })).toHaveCount(0)
      await byLink(page, "Take a tour").click()
      for (let i = 1; i <= 14; i++) {
        await expect(page.getByRole("complementary", { name: "Guided tour" })).toContainText(i + " / 14")
        await expect(page.locator("[data-touring=true]")).toHaveCount(1)
        if (i === 7) await checkLayout(page, "tour")
        await byLink(page, i === 14 ? "Finish tour" : "Next").click()
      }
      await expect(page).toHaveURL(base + "/pricing")
      await expect(page.locator("[data-touring=true]")).toHaveCount(0)
    }),
  )
}

for (const [n, lesson] of lessons.entries()) {
  test("complete " + lesson.slug + " with a mistake, correction and restart", () =>
    withPage(lesson.level ? [390, 1366, 320][n % 3] : 320, async (page) => {
      await page.goto(base + "/learn/" + lesson.slug)
      await byButton(page, "Test yourself").click()
      for (const [i, [term, , answer]] of lesson.words.entries()) {
        const sound = byButton(page, "Hear " + term)
        await expect(sound).toBeInViewport({ ratio: 1 })
        await expect(byButton(page, answer)).toBeInViewport({ ratio: 1 })
        if (i === 0) {
          await checkLayout(page, "quiz-" + lesson.slug)
          await byButton(page, lesson.words[1][2]).click()
          await expect(page.getByText(/Try again\./)).toBeInViewport({ ratio: 1 })
          await expect(sound).toBeInViewport({ ratio: 1 })
        }
        await byButton(page, answer).click()
        await expect(page.getByText("That’s right!")).toBeInViewport({ ratio: 1 })
        const advance = byButton(page, i === 4 ? "See results" : "Next")
        await expect(advance).toBeInViewport({ ratio: 1 })
        await expect(advance).toBeFocused()
        await advance.press("Enter")
      }
      await expect(page.getByText("4 of 5 right on your first try.")).toBeVisible()
      await expect(
        page.getByText("Free lesson results don’t count toward saved study history."),
      ).toBeVisible()
      await expect(byLink(page, "Browse JLPT samples")).toHaveAttribute("href", "/learn")
      await expect(byLink(page, "Explore study courses")).toHaveAttribute("href", "/study/courses")
      await expect(page.getByRole("link", { name: /Next lesson/ })).toHaveCount(0)
      if (!lesson.level) {
        await expect(page.getByText(/studied the five vowel sounds.*meet more kana/)).toBeVisible()
        await expect(byLink(page, "Try the JLPT N5 sample")).toHaveAttribute("href", "/learn/jlpt-n5")
      }
      await expect(byLink(page, "Set a daily goal")).toHaveAttribute(
        "href",
        "/sign-up?redirect_url=" + encodeURIComponent("/onboarding?course=" + lesson.slug + "&completed=1"),
      )
      await checkLayout(page, "finish")
      await byButton(page, "Switch light or dark theme").click()
      await expect(page.locator("html")).toHaveClass(/dark/)
      await checkLayout(page, "finish-dark")
      await byButton(page, lesson.level ? "Repeat lesson" : "Keep practicing vowels").click()
      await expect(byButton(page, "Test yourself")).toBeVisible()
    }),
  )
}
