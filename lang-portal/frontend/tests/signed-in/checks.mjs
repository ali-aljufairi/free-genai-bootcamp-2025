import assert from "node:assert/strict"
import test from "node:test"
import { chromium, expect } from "@playwright/test"
import { buildAssets, intercept } from "./bundle.mjs"

import { origin, button, link, tab, inspect, visit } from "./browser.mjs"
import { trialChecks } from "./trial.mjs"
import { onboardingCases } from "./onboarding.mjs"
import { pronunciation } from "./pronunciation.mjs"
import { libraryCases } from "./library.mjs"
import { clipCases } from "./clips.mjs"
import { quizCases } from "./quiz.mjs"
import { kanjiFieldsCases } from "./kanji-fields.mjs"
import { chatCases } from "./chat.mjs"
import { coachCases } from "./coach.mjs"
import { sidebarCases } from "./sidebar.mjs"
import { answerSoundCases } from "./answer-sounds.mjs"
import { stablePracticeChecks } from "../../components/study/practice/stable-surface.browser.mjs"

function initialDashboard(owner = "mock-learner") {
  return {
    owner,
    fetchedAt: Date.now(),
    prepareMs: 24,
    profile: {
      user: { display_name: "Haru" },
      settings: {
        user_id: 42,
        daily_review_target: 24,
        current_jlpt_level: 3,
        hide_english: false,
        ui_language: "en",
        timezone: "UTC",
      },
    },
    plan: { plan: "pro" },
    rewards: { headwear: "none", neckwear: "none", points: 4, items: [] },
    stats: { total_study_sessions: 7, items_in_review: 3, study_streak_days: 1, reviews_completed_today: 5 },
    progress: { total_words_studied: 33, total_available_words: 100 },
    calendar: { today: "2026-01-03", dates: ["2026-01-03"] },
    recent: { items: [], total: 0 },
  }
}

const waitingPlan = () => ({
  dashboardStart: { ...initialDashboard(), plan: undefined },
  streamPlan: true,
  recordTimings: true,
})

async function openPendingTutor(page, scenario) {
  scenario.dashboardStart.fetchedAt = Date.now()
  await visit(page, "/study/chat/chat-fixture")
  await expect(page.getByRole("status").filter({ hasText: "Checking your plan" })).toBeVisible()
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  await expect(page.getByRole("textbox", { name: "Message the tutor" })).toHaveCount(0)
  assert.deepEqual(await page.evaluate(() => window.calls), [])
  assert.equal(
    await page.evaluate(() => window.timings?.some((t) => t.name === "sorami.page_data_ready") ?? false),
    false,
  )
}

async function dashboard(page) {
  await visit(page, "/dashboard")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hello, Aki!")
  await expect(page.getByText("7 of 15 reviews today")).toBeVisible()
  await expect(link(page, "Review now")).toHaveAttribute("href", "/srs-review")
  await expect(page.getByText("4/5 correct")).toHaveCount(4)
  assert.equal(await page.evaluate(() => window.calls.some((c) => c.path.includes("/history?"))), false)
  await inspect(page)
  await page.keyboard.press("Tab")
  await expect(link(page, "Skip to content")).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("main")).toBeFocused()
  await button(page, "Show more").click()
  await expect(page.locator("#activity-list li")).toHaveCount(6)
  await button(page, "Calendar").click()
  await expect(page.getByRole("cell")).toHaveCount(28)
  await expect(page.locator("td[aria-current=date]")).toHaveCount(1)
  await button(page, "Recent activity").click()
  await button(page, "Show fewer").click()
  await expect(page.locator("#activity-list li")).toHaveCount(4)
  assert.equal(
    await page.evaluate(() => window.calls.some((c) => c.path.endsWith("/dashboard/activity_dates"))),
    false,
  )
  await link(page, "Review now").click()
  await expect(page).toHaveURL(origin + "/srs-review")
  await expect(page.getByRole("heading", { name: "Review", exact: true })).toBeVisible()
  assert.equal(
    await page.evaluate(
      () => window.calls.filter((c) => c.path.endsWith("/dashboard/quick-stats?include_calendar=1")).length,
    ),
    1,
  )
}

async function dailyUpdates(page) {
  await visit(page, "/dashboard")
  const bell = button(page, "Notifications")
  const dialog = page.getByRole("dialog")
  await bell.press("Enter")
  await expect(dialog).toContainText("3 reviews are due")
  await expect(dialog).not.toContainText("Daily review goal reached")
  await inspect(page, '[role="dialog"]')
  await page.keyboard.press("Escape")
  await expect(bell).toBeFocused()
  const edit = button(page, "Adjust today’s count")
  await edit.click()
  const count = page.getByRole("spinbutton", { name: "Reviews today" })
  await expect(count).toHaveValue("7")
  await count.fill("16")
  await button(page, "Save count").click()
  await expect(dialog.getByRole("alert")).toBeVisible()
  await expect(count).toHaveValue("16")
  await button(page, "Save count").click()
  await expect(page.getByText("16 reviews today · Goal 15 · Adjusted")).toBeVisible()
  await switchToDark(page)
  await bell.click()
  await expect(dialog).toContainText("Daily review goal reached")
  await inspect(page, '[role="dialog"]')
  await page.keyboard.press("Escape")
  await edit.click()
  await button(page, "Use recorded count").click()
  await expect(count).toHaveValue("7")
  await inspect(page, '[role="dialog"]')
  await button(page, "Save count").click()
  await expect(page.getByText("7 of 15 reviews today")).toBeVisible()
  await bell.click()
  await dialog.getByRole("link", { name: /Open review/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(origin + "/srs-review")
}

async function study(page, scenario) {
  await visit(page, "/study")
  await expect(link(page, "Review now")).toBeVisible()
  await expect(page.locator("#study-hub-header [data-mochi]")).toBeInViewport({ ratio: 1 })
  await inspect(page)
  const rows = page.locator("[data-study-type]")
  await expect(rows).toHaveCount(10)
  const setup = () =>
    page.evaluate(() =>
      window.calls
        .filter((c) => /\/(groups|flashcards\/courses)$/.test(c.path))
        .map((c) => c.path)
        .sort(),
    )
  await expect.poll(setup).toEqual(["/api/flashcards/courses", "/api/langportal/groups"])
  assert.equal(await page.evaluate(() => window.calls.some((c) => c.method !== "get")), false)
  for (const name of ["Read & review", "Speak & write", "Get help"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  }
  for (const [name, count] of [
    ["JLPT", 4],
    ["Speak & write", 3],
    ["Get help", 2],
    ["All", 10],
  ]) {
    await button(page, name).click()
    await expect(rows).toHaveCount(count)
  }
  await button(page, "Reorder").click()
  await expect(page.getByText(/A custom order shows activities in one list/)).toBeVisible()
  await expect(page.getByText(/Choose Reset and then Done to restore categories/)).toBeVisible()
  await inspect(page)
  await switchToDark(page)
  await inspect(page)
  const later = button(page, "Move Vocabulary later")
  const earlier = button(page, "Move Vocabulary earlier")
  const columns = page.viewportSize().width < 640 ? 1 : 2
  await expect
    .poll(() =>
      rows
        .first()
        .evaluate((row) => getComputedStyle(row.parentElement).gridTemplateColumns.split(" ").length),
    )
    .toBe(columns)
  await expect(later.locator(columns === 1 ? ".lucide-arrow-down" : ".lucide-arrow-right")).toBeVisible()
  await later.press("Enter")
  const first = page.locator("[data-study-type]").first()
  await expect(first).toHaveAttribute("data-study-type", "kanji")
  await expect(page.locator("p[aria-live=polite]")).toContainText("position 2")
  await expect(later).toBeFocused()
  await expect(later.locator(columns === 1 ? ".lucide-arrow-down" : ".lucide-arrow-down-left")).toBeVisible()
  await later.press("Space")
  await expect(page.locator("p[aria-live=polite]")).toContainText("position 3")
  await earlier.press("Enter")
  await expect(page.locator("p[aria-live=polite]")).toContainText("position 2")
  await button(page, "Done").click()
  await expect(page.getByRole("heading", { name: "Read & review" })).toHaveCount(0)
  await expect(page.getByText(/choose Reorder, Reset, then Done/)).toBeVisible()
  scenario.userId = "second-learner"
  await page.reload()
  await expect(first).toHaveAttribute("data-study-type", "words")
  delete scenario.userId
  await page.reload()
  await expect(first).toHaveAttribute("data-study-type", "kanji")
  await button(page, "Reorder").click()
  await button(page, "Reset").click()
  await button(page, "Done").click()
  await expect(first).toHaveAttribute("data-study-type", "words")
  await expect(page.getByRole("heading", { name: "Read & review" })).toBeVisible()
  await button(page, "Get help").click()
  const tutor = page.locator("#study-card-chat").getByRole("button", { name: /^Chat tutor/ })
  await tutor.focus()
  const prepared = await page.evaluate(() => window.warmedStudyRoutes.at(-1))
  await tutor.click()
  assert.equal(new URL(page.url()).pathname, prepared)
  await expect(page).toHaveURL(/^https:\/\/sorami\.invalid\/study\/chat\/chat-[\da-f-]{36}$/)
}

async function navigation(page) {
  await visit(page, "/dashboard")
  if (page.viewportSize().width < 640) await button(page, "Search actions").tap()
  else await page.keyboard.press("Control+k")
  const search = page.getByRole("combobox", { name: "Search destinations and activities" })
  await expect(search).toBeFocused()
  await search.fill("settings")
  await expect(page.getByRole("option", { selected: true })).toHaveText("Settings")
  await search.press("Enter")
  await expect(page).toHaveURL(origin + "/settings")
  await expect(page.getByLabel("Display name")).toBeVisible()
  await inspect(page, "body")
}

async function commandSearch(page) {
  if (page.viewportSize().width < 640) await page.setViewportSize({ width: 320, height: 640 })
  await visit(page, "/dashboard")
  const trigger = button(page, "Search actions")
  const input = page.getByRole("combobox", { name: "Search destinations and activities" })
  const selected = page.getByRole("option", { selected: true })
  await page.keyboard.press("Meta+k")
  await expect(input).toBeFocused()
  await expect(trigger).toBeHidden()
  assert.ok(
    await input.evaluate(async (el) => {
      await document.fonts.ready
      const context = document.createElement("canvas").getContext("2d")
      const style = getComputedStyle(el, "::placeholder")
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      return context.measureText(el.placeholder).width <= el.clientWidth
    }),
    "the complete search hint should fit next to the close button",
  )
  for (const [value, name] of [
    ["かんじ", "Practice · Kanji"],
    ["srs", "Review"],
    ["vocab list", "Vocabulary"],
    ["trial code", "Billing"],
  ]) {
    await input.fill(value)
    await expect(selected).toHaveText(name)
  }
  await input.fill("no such command")
  await expect(page.getByRole("status").filter({ hasText: "No matches" })).toBeVisible()
  await input.press("Escape")
  await expect(input).toHaveValue("")
  await expect(input).toBeFocused()
  await input.press("ArrowUp")
  await expect(selected).toBeInViewport({ ratio: 1 })
  await input.press("ArrowDown")
  await expect(selected).toHaveText("Today")
  await input.press("Tab")
  await expect(button(page, "Close search")).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(input).toBeHidden()
  await trigger.click()
  if (page.viewportSize().width > 640) {
    await page.getByRole("option", { name: "Vocabulary", exact: true }).hover()
    await expect(selected).toHaveText("Vocabulary")
    await expect(input).toBeFocused()
    await input.press("Enter")
    await expect(page).toHaveURL(origin + "/vocabulary")
  } else {
    await button(page, "Close search").tap()
    await expect(trigger).toBeFocused()
  }
}

async function focusReturn(page) {
  await visit(page, "/dashboard")
  const trigger = button(page, "Search actions")
  await trigger.click()
  await expect(page.getByRole("combobox")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
}

async function switchToDark(page) {
  if (page.viewportSize().width < 966) {
    await button(page, "Search actions").click()
    await page.getByRole("combobox", { name: "Search destinations and activities" }).fill("theme")
    await page.getByRole("option", { name: "Switch light or dark theme" }).click()
  } else {
    await button(page, "Switch light or dark theme").click()
  }
  await expect(page.locator("html")).toHaveClass(/dark/)
}

async function darkSettings(page) {
  await visit(page, "/settings")
  await switchToDark(page)
  await expect(page.getByLabel("Display name")).toBeVisible()
  await inspect(page)
}

async function review(page) {
  await visit(page, "/srs-review")
  await expect(button(page, "Retry")).toBeVisible()
  await button(page, "Retry").click()
  await expect(page.getByRole("status").filter({ hasText: /3 items due/ })).toBeVisible()
  for (const subject of ["vocabulary", "kanji", "grammar", "reading"]) {
    await expect(page.locator(`main a[href="/srs-review/${subject}"]`)).toBeVisible()
  }
  await inspect(page)
  await page.locator('main a[href="/srs-review/grammar"]').click()
  await expect(page).toHaveURL(origin + "/srs-review/grammar")
}

async function checkReviewAction(page, name) {
  const action = button(page, name)
  await expect(action).toBeVisible()
  const bounds = await action.boundingBox()
  const content = await page.getByRole("heading", { level: 1 }).boundingBox()
  if (page.viewportSize().width < 640) {
    assert.ok(Math.abs(bounds.x - content.x) <= 1, name + " aligns with the review heading")
    assert.ok(Math.abs(bounds.width - content.width) <= 1, name + " fills the review on phones")
  } else {
    assert.ok(bounds.width < content.width, name + " stays compact on desktop")
  }
}

async function practice(page, subject) {
  await visit(page, "/srs-review/" + subject)
  await checkReviewAction(page, "Start review")
  await button(page, "Start review").click()
  const prompt = page.getByRole("heading", { name: /青いです/ })
  await expect(prompt).toBeVisible()
  await expect(prompt).toBeFocused()
  const settings = await button(page, "Practice settings").boundingBox()
  assert.ok(settings.width >= 44 && settings.height >= 44)
  await inspect(page)
  const choice = page.getByRole("list", { name: "Answer choices" }).getByRole("button").nth(1)
  await choice.focus()
  const scroll = () => page.evaluate(() => [window.scrollY, document.querySelector("main").scrollTop])
  const before = await scroll()
  await page.keyboard.press("2")
  await expect(page.getByText("Correct!", { exact: true })).toBeVisible()
  await expect(choice).toBeFocused()
  assert.deepEqual(await scroll(), before)
  await checkReviewAction(page, "Save and finish")
  await expect(button(page, "Save and finish")).toBeInViewport({ ratio: 1 })
  await page.keyboard.press("Enter")
  await expect(page.getByRole("alert")).toContainText("answers are still here")
  await checkReviewAction(page, "Retry save")
  await button(page, "Retry save").click()
  await expect(page.getByText("1 of 1 correct")).toBeVisible()
  await checkReviewAction(page, "Next review set")
  const requests = await page.evaluate(() =>
    window.calls.filter((call) => call.method === "post" && call.path !== "/api/langportal/furigana"),
  )
  assert.equal(requests.length, 3)
  assert.equal(requests[0].body.level, 0)
  assert.equal(requests[0].body.use_srs, true)
  assert.equal(requests[1].path, "/api/langportal/" + subject + "/submit")
  assert.deepEqual(requests[1].body, { session_id: 200, answers: [{ question_id: 724, answer: 1 }] })
  assert.deepEqual(requests[2], requests[1])
}

async function vocabulary(page) {
  await visit(page, "/vocabulary")
  await expect(page.getByText("Sky", { exact: true })).toBeVisible()
  await inspect(page)
  await page.keyboard.press("/")
  const input = page.getByRole("searchbox")
  await expect(input).toBeFocused()
  await input.fill("empty")
  await expect(page.getByText("No matching entries")).toBeVisible()
  await input.press("Escape")
  await expect(page.getByText("Sky", { exact: true })).toBeVisible()
  await button(page, "N5").click()
  await button(page, "Filters").click()
  await page.getByRole("checkbox", { name: "Favorites" }).check()
  await expect(page.getByRole("link", { name: "Manage group" })).toBeVisible()
  assert.equal(new URL(page.url()).searchParams.get("group"), "111")
  assert.equal(new URL(page.url()).searchParams.get("jlpt"), "5")
  await visit(page, "/vocabulary?group=404")
  await expect(page.getByText("Group unavailable")).toBeVisible()
  assert.equal(
    await page.evaluate(() => window.calls.some((call) => /words\/search|\/kanji\?/.test(call.path))),
    false,
  )
}

async function flashcards(page, subject) {
  await visit(page, "/srs-review/" + subject)
  await button(page, "Start review").click()
  await expect(page.getByRole("heading", { name: "Choose the match" })).toBeVisible()
  await page.getByRole("button", { name: /Earth/ }).click()
  await expect(page.getByText("The answer is Sky.")).toBeVisible()
  await checkReviewAction(page, "Save and finish")
  await expect(button(page, "Save and finish")).toBeInViewport({ ratio: 1 })
  await button(page, "Save and finish").click()
  await expect(page.getByText("0 of 1 correct")).toBeVisible()
  await expect(page.getByText("You chose Earth")).toBeVisible()
  const calls = await page.evaluate(() =>
    window.calls.filter((call) => call.method === "post" && call.path !== "/api/langportal/furigana"),
  )
  assert.equal(calls[0].body.content_source, "srs")
  assert.equal(calls[0].body.flashcard_type, subject === "kanji" ? "kanji" : "word")
  assert.deepEqual(calls[1].body, { session_id: 201, answers: [{ card_id: 821, answer: 3 }] })
  await inspect(page)
}

async function settings(page, scenario) {
  await visit(page, "/settings")
  const name = page.getByLabel("Display name")
  await expect(name).toHaveValue("Aki")
  await inspect(page)
  await name.fill("Haru")
  await tab(page, "Learning").click()
  const daily = page.getByLabel("Daily review target")
  await daily.fill("101")
  await expect(button(page, "Save changes")).toBeDisabled()
  await daily.fill("20")
  await tab(page, "Account").click()
  await expect(name).toHaveValue("Haru")
  await button(page, "Save").click()
  await expect(page.getByText("Name saved.")).toBeVisible()
  await tab(page, "Learning").click()
  await expect(daily).toHaveValue("20")
  await button(page, "Save changes").click()
  await expect(page.getByText("Changes saved.")).toBeVisible()
  assert.deepEqual(
    await page.evaluate(() => window.calls.filter((c) => c.method === "put").map((c) => c.patch)),
    [{ display_name: "Haru" }, { daily_review_target: 20 }],
  )
  await tab(page, "Billing").click()
  await expect(page.getByText("Pro plan", { exact: true })).toBeVisible()
  await tab(page, "Practice").click()
  await expect(button(page, "N4")).toHaveAttribute("aria-pressed", "true")
  await button(page, "N3").click()
  await button(page, "Save practice settings").click()
  await visit(page, "/study/words")
  await expect(button(page, "N3")).toHaveAttribute("aria-pressed", "true")
  scenario.userId = "second-learner"
  await page.reload()
  await expect(button(page, "N4")).toHaveAttribute("aria-pressed", "true")
}

async function firstVisit(page) {
  await visit(page, "/dashboard")
  await expect(page.getByText("Welcome, Aki!")).toBeVisible()
  await expect(page.locator('main a[href="/learn/jlpt-n4"]')).toBeVisible()
  await expect(page.getByText("No recent activity")).toBeVisible()
  await visit(page, "/study")
  await expect(link(page, "Try a free lesson")).toHaveAttribute("href", "/learn")
  await expect(link(page, "See plans")).toHaveAttribute("href", "/pricing")
  await inspect(page)
}

async function gated(page, target) {
  await visit(page, "/vocabulary")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(link(page, "Try a free lesson")).toHaveAttribute("href", "/learn")
  await inspect(page)
  assert.equal(
    await page.evaluate(() => window.calls.some((call) => call.path.includes("words/search"))),
    false,
  )
  await page
    .locator("main")
    .getByRole("link", { name: target === "/pricing" ? "Compare plans" : "Sign in" })
    .click()
  await expect(page).toHaveURL((url) => url.pathname === target)
  if (target === "/sign-in") assert.equal(new URL(page.url()).searchParams.get("redirect_url"), "/vocabulary")
}

async function changedSettings(page) {
  await visit(page, "/study/words")
  await button(page, "N2").click()
  await page.getByLabel("Session length").selectOption("5")
  await page.getByText("Practice options", { exact: true }).click()
  await page.getByLabel("Shuffle answer options").uncheck()
  await page.getByLabel("Correct answers for mastery").selectOption("4")
  await page.getByLabel("Meaning").selectOption("hide")
  await expect(button(page, "Start practice")).toBeDisabled()
  await page.getByLabel("Meaning").selectOption("ask")
  await page.getByLabel("Time target per question").selectOption("10")
  await expect(button(page, "Start practice")).toBeInViewport({ ratio: 1 })
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await button(page, "Start practice").click()
  const settings = button(page, "Practice settings")
  const timer = page.getByRole("timer")
  await expect(timer).toHaveText("10s")
  await page.clock.runFor(2100)
  await expect(timer).toHaveText("8s")
  await settings.click()
  await expect(page.getByRole("heading", { name: "Practice settings" })).toBeFocused()
  await page.clock.runFor(3000)
  await expect(timer).toHaveText(/8s$/)
  await page.keyboard.press("1")
  await page.keyboard.press("Escape")
  await expect(settings).toBeFocused()
  await expect(page.getByText("1 of 1", { exact: true })).toBeVisible()
  await expect(timer).toHaveText("8s")
  await page.clock.runFor(1000)
  await expect(timer).toHaveText("7s")
  await settings.click()
  await page.getByLabel("Time target per question").selectOption("20")
  await button(page, "Resume").click()
  await expect(timer).toHaveText("17s")
  await page.clock.resume()
  await page.getByRole("button", { name: /Earth/ }).click()
  await settings.click()
  await expect(page.getByText(/You’ve answered 1 of 1.*discards those answers/)).toBeVisible()
  await page.getByText("Practice options", { exact: true }).evaluate((summary) => summary.click())
  const originalViewport = page.viewportSize()
  for (const [width, height] of [
    [390, 664],
    [1024, 768],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator("main").evaluate((main) => {
      main.scrollTop = 0
    })
    await expect(button(page, "Resume")).toBeInViewport({ ratio: 1 })
    await expect(button(page, "Start new set")).toBeInViewport({ ratio: 1 })
  }
  await page.setViewportSize(originalViewport)
  await page.getByLabel("Session length").selectOption("20")
  await button(page, "Start new set").click()
  await expect(page.getByRole("alertdialog")).toBeVisible()
  await button(page, "Keep this set").click()
  await expect(page.getByText("The answer is Sky.")).toBeVisible()
  await settings.click()
  await expect(page.getByLabel("Session length")).toHaveValue("5")
  await button(page, "Resume").click()
  await expect(page.getByText("The answer is Sky.")).toBeVisible()
  await button(page, "Save and finish").click()
  await expect(page.getByText("0 of 1 correct")).toBeVisible()
  const requests = await page.evaluate(() =>
    window.calls.filter((call) => call.method === "post" && call.path !== "/api/langportal/furigana"),
  )
  assert.equal(requests.length, 2)
  const [start] = requests
  assert.deepEqual(start.body.filters.jlpt_levels, [2])
  assert.equal(start.body.shuffle_options, false)
  assert.equal(start.body.required_correct_count, 4)
  assert.equal(start.body.card_count, 5)
  assert.equal(start.body.content_source, "jlpt")
  await button(page, "Change settings").click()
  await expect(page.getByLabel("Session length")).toHaveValue("5")
}

async function conversationRuby(page) {
  if (page.viewportSize().width < 640) await page.setViewportSize({ width: 320, height: 844 })
  await visit(page, "/study/companion-study/fixture")
  const reading = page.locator("main ruby rt").filter({ hasText: "しゅうまつ" })
  await expect(reading).toBeVisible()
  const measure = () =>
    reading.evaluate((rt) => {
      let card = rt.parentElement
      while (card && getComputedStyle(card).backgroundColor === "rgba(0, 0, 0, 0)") card = card.parentElement
      const luminance = (rgb) =>
        rgb
          .match(/\d+/g)
          .map((value) => Number(value) / 255)
          .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
          .reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0)
      const style = getComputedStyle(rt)
      const colors = [style.color, getComputedStyle(card).backgroundColor].map(luminance)
      const main = rt.closest("main")
      return {
        contrast: (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05),
        size: Number.parseFloat(style.fontSize),
        overflow: main.scrollWidth - main.clientWidth,
      }
    })
  for (const theme of ["light", "dark"]) {
    await expect(page.locator("html")).toHaveClass(new RegExp(theme))
    await page.evaluate(() => (document.documentElement.style.fontSize = "100%"))
    const regular = await measure()
    assert.ok(regular.contrast >= 4.5, `${theme} at 100%: ${regular.contrast}`)
    assert.ok(regular.size >= 12)
    assert.ok(regular.overflow <= 1)
    await page.evaluate(() => (document.documentElement.style.fontSize = "150%"))
    const enlarged = await measure()
    assert.ok(enlarged.contrast >= 4.5, `${theme} at 150%: ${enlarged.contrast}`)
    assert.ok(enlarged.size >= regular.size * 1.49)
    assert.ok(enlarged.overflow <= 1)
    if (theme === "light") await button(page, "Switch light or dark theme").click()
  }
}

test("offline signed-in components", async (t) => {
  const assets = await buildAssets()
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  t.after(() => browser.close())
  await stablePracticeChecks(t, browser, assets)
  const cases = [
    ...trialChecks,
    ...onboardingCases,
    ...libraryCases,
    [
      "OpenAI pronunciation opt-in, fallback, stop and account isolation",
      { voiceAvailable: true },
      pronunciation,
    ],
    ...kanjiFieldsCases,
    ["Conversation furigana contrast in both themes at default and larger text sizes", {}, conversationRuby],
    [
      "hidden translations, explicit reveal and required answer choices",
      { hideEnglish: true },
      async (page) => {
        await visit(page, "/vocabulary")
        await expect(page.getByRole("heading", { name: "空", exact: true })).toBeVisible()
        const sky = page.getByText("Sky", { exact: true })
        await expect(sky).toHaveCount(0)
        const item = page
          .getByRole("listitem")
          .filter({ has: page.getByRole("heading", { name: "空", exact: true }) })
        await button(item, "Show English").click()
        await expect(sky).toBeVisible()
        await button(item, "Hide English").click()
        await expect(sky).toHaveCount(0)
        await visit(page, "/grammar/71")
        await button(page, "Show English").click()
        await expect(page.getByText("It is a mountain.")).toBeVisible()
        await visit(page, "/learn/jlpt-n5")
        await expect(button(page, "Show English")).toBeVisible()
        await expect(sky).toHaveCount(0)
        await button(page, "Test yourself").click()
        await expect(button(page, "Sky")).toBeVisible()
      },
    ],
    ...quizCases,
    [
      "verified Chat opens with no browser reads while the full Clerk session is loading",
      { dashboardStart: initialDashboard(), recordTimings: true, delaySession: true },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now()
        await visit(page, "/study/chat/chat-fixture")
        const input = page.getByRole("textbox", { name: "Message the tutor" })
        await input.fill("Draft for this account")
        await expect(button(page, "Send message")).toBeEnabled()
        await expect
          .poll(() => page.evaluate(() => window.timings?.some((t) => t.name === "sorami.chat_input_ready")))
          .toBe(true)
        const { calls, timings } = await page.evaluate(() => ({
          calls: window.calls,
          timings: window.timings,
        }))
        assert.deepEqual(calls, [])
        assert.equal(
          timings.some((t) => t.name === "sorami.session_ready"),
          false,
        )
        assert.equal(
          timings.find((t) => t.name === "sorami.chat_input_ready").attributes.page,
          "/study/chat/[id]",
        )
        assert.doesNotMatch(JSON.stringify(timings), /chat-fixture|mock-learner|Draft/)
        await page.evaluate(() => window.selectFixtureAccount("alternate"))
        await expect(input).toHaveValue("")
        await expect
          .poll(() => page.evaluate(() => window.calls.some((c) => c.path.endsWith("/subscription/plan"))))
          .toBe(true)
      },
    ],
    [
      "a prepared free plan blocks the Chat composer without a client round trip",
      { dashboardStart: { ...initialDashboard(), plan: { plan: "free" } } },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now()
        await visit(page, "/study/chat/chat-fixture")
        await expect(link(page, "Compare plans")).toBeVisible()
        await expect(page.getByRole("textbox", { name: "Message the tutor" })).toHaveCount(0)
        assert.deepEqual(await page.evaluate(() => window.calls), [])
      },
    ],
    [
      "a streamed plan opens Chat without a second request or an early ready sample",
      { ...waitingPlan(), plan: "free", delaySession: true },
      async (page, scenario) => {
        await openPendingTutor(page, scenario)
        await page.evaluate(() => window.finishPlan({ plan: "pro" }))
        await page.getByRole("textbox", { name: "Message the tutor" }).fill("Local draft")
        await expect(button(page, "Send message")).toBeEnabled()
        await expect
          .poll(() =>
            page.evaluate(
              () => window.timings?.find((t) => t.name === "sorami.page_data_ready")?.attributes.startup,
            ),
          )
          .toBe("pending_plan")
        assert.deepEqual(await page.evaluate(() => window.calls), [])
        await page.evaluate(() => {
          window.dispatchEvent(new Event("visibilitychange"))
        })
        await expect(link(page, "Compare plans")).toBeVisible()
        assert.equal(
          await page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/subscription/plan")).length),
          1,
        )
      },
    ],
    [
      "a plan received before hydration makes Chat interactive by the first ready sample",
      { ...waitingPlan(), streamPlan: "resolved", plan: "free", delaySession: true },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now()
        await visit(page, "/study/chat/chat-fixture")
        await expect
          .poll(() => page.evaluate(() => window.timings?.some((t) => t.name === "sorami.page_data_ready")))
          .toBe(true)
        const { timings, calls } = await page.evaluate(() => ({
          timings: window.timings,
          calls: window.calls,
        }))
        const ready = timings.find((t) => t.name === "sorami.page_data_ready")
        const input = timings.find((t) => t.name === "sorami.chat_input_ready")
        assert.equal(ready.attributes.startup, "pending_plan")
        assert.ok(input && input.value <= ready.value)
        assert.deepEqual(calls, [])
        await page.getByRole("textbox", { name: "Message the tutor" }).fill("日本語")
        await expect(button(page, "Send message")).toBeEnabled()
        await link(page, "Study activities").click()
        await expect(page).toHaveURL(origin + "/study")
      },
    ],
    [
      "a streamed free plan keeps the paid composer closed",
      waitingPlan(),
      async (page, scenario) => {
        await openPendingTutor(page, scenario)
        await page.evaluate(() => window.finishPlan({ plan: "free" }))
        await expect(link(page, "Compare plans")).toBeVisible()
        assert.deepEqual(await page.evaluate(() => window.calls), [])
      },
    ],
    [
      "an old account's pending plan cannot unlock the next account",
      { ...waitingPlan(), plan: "free" },
      async (page, scenario) => {
        await openPendingTutor(page, scenario)
        await page.evaluate(() => window.selectFixtureAccount("alternate"))
        await expect(link(page, "Compare plans")).toBeVisible()
        await page.evaluate(() => window.finishPlan({ plan: "pro" }))
        await expect(link(page, "Compare plans")).toBeVisible()
        await expect(page.getByRole("textbox", { name: "Message the tutor" })).toHaveCount(0)
        assert.equal(
          await page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/subscription/plan")).length),
          1,
        )
      },
    ],
    [
      "a stale pending plan from an older document cannot unlock the tutor",
      { ...waitingPlan(), plan: "free" },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now() - 60_000
        await visit(page, "/study/chat/chat-fixture")
        await page.evaluate(() => window.finishPlan({ plan: "pro" }))
        await expect(link(page, "Compare plans")).toBeVisible()
        assert.equal(
          await page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/subscription/plan")).length),
          1,
        )
      },
    ],
    ...["interrupted", "stalled", "expired"].map((failure) => [
      "plan stream fallback uses one authenticated request when " + failure,
      { ...waitingPlan(), plan: "free" },
      async (page, scenario) => {
        await openPendingTutor(page, scenario)
        if (failure === "interrupted") await page.evaluate(() => window.interruptPlan())
        if (failure === "expired")
          await page.evaluate(() => window.finishPlan({ plan: "pro", trial_ends_at: "2000-01-01T00:00:00Z" }))
        await expect(link(page, "Compare plans")).toBeVisible()
        assert.deepEqual(await page.evaluate(() => window.calls.map((c) => c.path)), [
          "/api/langportal/subscription/plan",
        ])
      },
    ]),
    ...chatCases,
    ...clipCases,
    ...coachCases,
    ...sidebarCases,
    ...answerSoundCases,
    [
      "a previous API version can still load the calendar on its own",
      { olderApi: true },
      async (page) => {
        await visit(page, "/dashboard")
        await button(page, "Calendar").click()
        await expect(page.getByRole("cell")).toHaveCount(28)
        assert.equal(
          await page.evaluate(
            () => window.calls.filter((c) => c.path.endsWith("/dashboard/activity_dates")).length,
          ),
          1,
        )
      },
    ],
    ["daily corrections and notifications", { reviewsToday: 7, failCorrection: true }, dailyUpdates],
    [
      "empty notifications and account change",
      { firstVisit: true },
      async (page) => {
        await visit(page, "/dashboard")
        await button(page, "Notifications").click()
        await expect(page.getByRole("dialog")).toContainText("No notifications right now")
        await page.evaluate(() => window.selectFixtureAccount("alternate"))
        await expect(page.getByRole("dialog")).toHaveCount(0)
      },
    ],
    ["dashboard, keyboard skip and calendar", { reviewsToday: 7 }, dashboard],
    [
      "a prepared dashboard needs no browser reads and is discarded on account change",
      { dashboardStart: initialDashboard(), recordTimings: true },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now()
        await visit(page, "/dashboard")
        const title = page.getByRole("heading", { level: 1 })
        await expect(title).toHaveText("Hello, Haru!")
        await expect(page.getByText("5 of 24 reviews today")).toBeVisible()
        await button(page, "Calendar").click()
        await expect(page.getByRole("cell")).toHaveCount(28)
        assert.deepEqual(await page.evaluate(() => window.calls), [])
        await expect.poll(() => page.evaluate(() => window.timings?.length)).toBe(5)
        const timings = await page.evaluate(() => window.timings)
        assert.deepEqual(
          timings.map((t) => t.name),
          [
            "sorami.shell_mounted",
            "sorami.session_ready",
            "sorami.page_data_ready",
            "sorami.document_ttfb",
            "sorami.dashboard_prepare",
          ],
        )
        assert.equal(timings[2].attributes.startup, "prepared")
        assert.equal(timings[2].attributes.document_load, "navigate")
        assert.deepEqual(timings[3].attributes, { page: "/dashboard" })
        assert.deepEqual(timings[4].attributes, { dashboard_reads: "7" })
        assert.equal(timings[4].value, 24)
        assert.doesNotMatch(JSON.stringify(timings), /mock-learner|Haru/)
        await page.evaluate(() => window.selectFixtureAccount("alternate"))
        await expect(title).toHaveText("Hello, Ren!")
        await expect(page.getByText("7 reviews a day")).toBeVisible()
        await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
        await expect(title).toHaveText("Hello, Aki!")
      },
    ],
    [
      "a startup timeout falls back to browser data and reports only the stage",
      { dashboardStart: "session_timeout", recordTimings: true },
      async (page) => {
        await visit(page, "/dashboard")
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hello, Aki!")
        await expect
          .poll(() =>
            page.evaluate(
              () => window.timings?.find((t) => t.name === "sorami.page_data_ready")?.attributes.startup,
            ),
          )
          .toBe("session_timeout")
        const timings = await page.evaluate(() => window.timings)
        assert.equal(
          timings.some((t) => t.name === "sorami.dashboard_prepare"),
          false,
        )
        assert.doesNotMatch(JSON.stringify(timings), /mock-learner|Aki/)
      },
    ],
    [
      "a partial dashboard only requests the missing section",
      { dashboardStart: initialDashboard() },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now()
        delete scenario.dashboardStart.stats
        await visit(page, "/dashboard")
        await expect(page.getByText("24 reviews a day")).toBeVisible()
        await expect(link(page, "Review now")).toBeVisible()
        assert.deepEqual(await page.evaluate(() => window.calls.map((c) => c.path)), [
          "/api/langportal/dashboard/quick-stats?include_calendar=1",
        ])
      },
    ],
    [
      "a different account cannot consume the dashboard response",
      { dashboardStart: initialDashboard("alternate"), recordTimings: true },
      async (page, scenario) => {
        scenario.dashboardStart.fetchedAt = Date.now()
        await visit(page, "/dashboard")
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hello, Aki!")
        await expect(page.getByText("15 reviews a day")).toBeVisible()
        await expect
          .poll(() =>
            page.evaluate(
              () => window.timings?.find((t) => t.name === "sorami.page_data_ready")?.attributes.startup,
            ),
          )
          .toBe("discarded")
        assert.equal(
          await page.evaluate(() =>
            window.calls.some((c) => c.path.endsWith("/dashboard/quick-stats?include_calendar=1")),
          ),
          true,
        )
      },
    ],
    ["study filters, reorder and session links", {}, study],
    ["custom practice and keeping an answered set", {}, changedSettings],
    ["command navigation", {}, navigation],
    ["command visibility, keyboard and pointer agreement", {}, commandSearch],
    ["return focus on Escape", {}, focusReturn],
    ["dark settings", {}, darkSettings],
    ["review error recovery", { failStats: true }, review],
    [
      "empty review queue",
      { due: 0 },
      async (page) => {
        await visit(page, "/srs-review")
        await expect(link(page, "Study something new")).toHaveAttribute("href", "/study")
      },
    ],
    ...["grammar", "reading"].map((subject) => [
      subject + " practice, feedback and retry",
      { failSave: true },
      (page) => practice(page, subject),
    ]),
    ...["vocabulary", "kanji"].map((subject) => [
      subject + " flashcard feedback and save",
      {},
      (page) => flashcards(page, subject),
    ]),
    [
      "course picker keeps All units above the order from the API",
      { courseUnits: [1, 2, 10, 13].map((id) => ({ id, name: `Unit ${id}`, path: String(id) })) },
      async (page) => {
        await visit(page, "/study/courses")
        await page.getByRole("combobox", { name: "Course", exact: true }).selectOption("1")
        await expect(
          page.getByRole("combobox", { name: "Unit", exact: true }).getByRole("option"),
        ).toHaveText(["All units", "Unit 1", "Unit 2", "Unit 10", "Unit 13"])
      },
    ],
    [
      "Flashcards links to the named vocabulary and kanji practice activities",
      {},
      async (page) => {
        await visit(page, "/study/flashcards")
        const main = page.getByRole("main")
        const vocabulary = main.getByRole("link", { name: /Vocabulary practice/ })
        await expect(vocabulary).toHaveAttribute("href", "/study/words")
        await expect(main.getByRole("link", { name: /Kanji practice/ })).toHaveAttribute(
          "href",
          "/study/kanji",
        )
        await vocabulary.click()
        await expect(page).toHaveURL(origin + "/study/words")
      },
    ],
    [
      "Study planner states when the plan will be emailed and available to read",
      { email: "learner@sorami.example" },
      async (page) => {
        await visit(page, "/study/agent/planner-fixture")
        await expect(button(page, "Create and email plan")).toBeEnabled()
        await expect(page.getByText("learner@sorami.example")).toBeVisible()
        await expect(page.getByText(/You can read it here after sending/)).toBeVisible()
        assert.equal(await page.evaluate(() => window.calls.some((call) => call.method === "post")), false)
      },
    ],
    ["new free learner", { plan: "free", firstVisit: true }, firstVisit],
    [
      "former subscriber with due items",
      { plan: "free" },
      async (page) => {
        await visit(page, "/dashboard")
        await expect(page.getByText("4/5 correct")).toHaveCount(4)
        await expect(link(page, "Try a free lesson")).toHaveAttribute("href", "/learn/jlpt-n4")
        await expect(link(page, "Review now")).toHaveCount(0)
      },
    ],
    ["visitor sign-in prompt", { plan: "visitor" }, (page) => gated(page, "/sign-in")],
    ["free account plan prompt", { plan: "free" }, (page) => gated(page, "/pricing")],
    ["paid vocabulary and unavailable groups", { plan: "basic" }, vocabulary],
    ["settings validation, drafts and saves", {}, settings],
  ]
  for (const [width, height] of [
    [1366, 850],
    [390, 844],
    [320, 640],
  ]) {
    for (const [title, scenario, check] of cases) {
      if (
        width === 320 &&
        ![
          "daily corrections and notifications",
          "study filters, reorder and session links",
          "learning history, optional summary sharing and account change",
          "first hiragana lesson through dashboard",
        ].includes(title)
      )
        continue
      await t.test(width + "px " + title, async (t) => {
        const issues = []
        const page = await browser.newPage({
          viewport: { width, height },
          isMobile: width < 640,
          hasTouch: width < 640,
          serviceWorkers: "block",
          offline: true,
          reducedMotion: "reduce",
        })
        t.after(() => page.close())
        page.setDefaultTimeout(4000)
        page.on("pageerror", (error) => issues.push(error.message))
        page.on("console", (msg) => {
          if (msg.type() === "error") issues.push(msg.text())
        })
        const learner = { plan: "pro", ...scenario }
        await intercept(page, assets, learner, issues)
        await check(page, learner)
        assert.deepEqual(issues, [])
      })
    }
  }
})
