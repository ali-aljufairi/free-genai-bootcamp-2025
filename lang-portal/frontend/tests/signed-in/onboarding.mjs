import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { origin, button, link, inspect, visit } from "./browser.mjs"

const goal = (page) => page.getByRole("spinbutton", { name: "Daily review target" })
const radio = (page, name) => page.getByRole("radio", { name })
const submit = (page) => button(page, "Save and start lesson")
const marker = (page) => page.getByText("Last completed on this device", { exact: true })
const markedLesson = (page) => page.locator("main a[href^='/learn/']").filter({ has: marker(page) })

async function savedGoals(page) {
  return page.evaluate(() =>
    window.calls
      .filter((c) => c.method === "put" && c.path === "/api/langportal/users/me/settings")
      .map((c) => c.patch),
  )
}

async function saveGoal(page) {
  await visit(page, "/onboarding")
  await expect(radio(page, /JLPT N4/)).toBeChecked()
  await expect(goal(page)).toHaveValue("15")
  await inspect(page)
  await page.getByText("JLPT N2", { exact: true }).click()
  await goal(page).fill("101")
  await submit(page).click()
  assert.deepEqual(await savedGoals(page), [])
  await goal(page).fill("23")
  await submit(page).click()
  await expect(page.getByRole("alert")).toContainText("wasn’t saved")
  await expect(radio(page, /JLPT N2/)).toBeChecked()
  await expect(goal(page)).toHaveValue("23")
  await submit(page).click()
  await expect(page).toHaveURL(origin + "/learn/jlpt-n2")
  await expect(page.getByRole("heading", { name: "Reading the news" })).toBeVisible()
  const patch = { current_jlpt_level: 2, daily_review_target: 23 }
  assert.deepEqual(await savedGoals(page), [patch, patch])
}

async function skipSetup(page) {
  await visit(page, "/onboarding")
  await expect(page.getByRole("alert")).toContainText("couldn’t load")
  await button(page, "Try again").click()
  await expect(radio(page, /JLPT N4/)).toBeChecked()
  await goal(page).fill("78")
  await link(page, "Skip for now").click()
  await expect(page).toHaveURL(origin + "/dashboard")
  await expect(page.getByText("15 reviews a day")).toBeVisible()
  assert.deepEqual(await savedGoals(page), [])
}

async function finishLesson(page, answers) {
  await button(page, "Test yourself").click()
  for (const [index, answer] of answers.entries()) {
    if (!index) {
      await button(page, answers[1]).click()
      await expect(page.getByText(/Try again\./)).toBeVisible()
    }
    await button(page, answer).click()
    await expect(page.getByText("That’s right!")).toBeVisible()
    await button(page, index === answers.length - 1 ? "See results" : "Next").click()
  }
  await expect(page.getByText("4 of 5 right on your first try.")).toBeVisible()
  await expect(page.getByText("Free lesson results don’t count toward saved study history.")).toBeVisible()
  assert.equal(await page.evaluate(() => window.calls.some((c) => c.method === "post")), false)
}

async function nextIntroduction(page, label, href, alternateLesson) {
  const hero = page.getByRole("region", { name: /Welcome/ })
  await expect(link(hero, label)).toHaveAttribute("href", href)
  await expect(page.getByText("No recent activity")).toBeVisible()
  assert.equal(await page.evaluate(() => window.calls.some((c) => c.method === "post")), false)
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(hero).toContainText("Ren!")
  await expect(link(hero, "Try a free lesson")).toHaveAttribute("href", alternateLesson)
  await expect(link(hero, label)).toHaveCount(0)
}

async function beginner(page) {
  await visit(page, "/onboarding")
  await page.getByText("From zero", { exact: true }).click()
  await expect(radio(page, /From zero/)).toBeChecked()
  await submit(page).click()
  await expect(page).toHaveURL(origin + "/learn/hiragana")
  assert.deepEqual(await savedGoals(page), [{ current_jlpt_level: 5 }])
  await inspect(page)
  await finishLesson(page, ["a", "i", "u", "e", "o"])
  await expect(marker(page)).toBeVisible()
  await link(page, "Go to dashboard").click()
  await expect(page).toHaveURL(origin + "/dashboard")
  await expect(page.getByText("JLPT N5", { exact: true })).toBeVisible()
  await nextIntroduction(page, "Try your first words", "/learn/jlpt-n5", "/learn")
  await visit(page, "/learn")
  await expect(markedLesson(page)).toHaveAttribute("href", "/learn/hiragana")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(marker(page)).toHaveCount(0)
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(markedLesson(page)).toHaveAttribute("href", "/learn/hiragana")
  await page.locator('main a[href="/learn/jlpt-n5"]').click()
  await finishLesson(page, ["Sky", "Cat", "Water", "Mountain", "Bird"])
  await expect(marker(page)).toBeVisible()
  await link(page, "Browse JLPT samples").click()
  await expect(markedLesson(page)).toHaveAttribute("href", "/learn/jlpt-n5")
  await inspect(page)
}

async function lessonSignup(page, scenario) {
  await visit(page, "/")
  await button(page, "JLPT N3").click()
  await link(page, "Try JLPT N3").click()
  await expect(page).toHaveURL(origin + "/learn/jlpt-n3")
  await finishLesson(page, ["Agreement", "Judgment", "Influence", "Result", "Solution"])
  await expect(marker(page)).toHaveCount(0)
  await link(page, "Set a daily goal").click()
  const complete = button(page, "Complete fixture sign-up")
  const destination = "/onboarding?course=jlpt-n3&completed=1"
  await expect(complete).toHaveAttribute("data-return", destination)
  scenario.plan = "free"
  await complete.click()
  await expect(page).toHaveURL(origin + destination)
  await expect(radio(page, /JLPT N3/)).toBeChecked()
  await goal(page).fill("12")
  await button(page, "Save and go to dashboard").click()
  await expect(page).toHaveURL(origin + "/dashboard")
  await expect(page.getByText("12 reviews a day")).toBeVisible()
  await expect(page.getByText("JLPT N3", { exact: true })).toBeVisible()
  assert.deepEqual(await savedGoals(page), [{ current_jlpt_level: 3, daily_review_target: 12 }])
  await nextIntroduction(page, "Choose a course", "/study/courses", "/learn/jlpt-n3")
  await visit(page, "/learn")
  await expect(markedLesson(page)).toHaveAttribute("href", "/learn/jlpt-n3")
}

async function lessonWithoutStorage(page) {
  await page.addInitScript(() => {
    for (const method of ["getItem", "setItem"]) {
      const original = Storage.prototype[method]
      Storage.prototype[method] = function (key, ...args) {
        if (key.startsWith("sorami:intro:")) throw new DOMException("Storage is unavailable", "SecurityError")
        return original.call(this, key, ...args)
      }
    }
  })
  await visit(page, "/learn/hiragana")
  await finishLesson(page, ["a", "i", "u", "e", "o"])
  await expect(marker(page)).toHaveCount(0)
  await link(page, "Browse JLPT samples").click()
  await expect(page).toHaveURL(origin + "/learn")
  await expect(marker(page)).toHaveCount(0)
}

async function changeCourse(page) {
  await visit(page, "/onboarding?course=jlpt-n1&completed=1")
  await expect(radio(page, /JLPT N1/)).toBeChecked()
  await expect(button(page, "Save and go to dashboard")).toBeVisible()
  await page.getByText("JLPT N4", { exact: true }).click()
  await submit(page).click()
  await expect(page).toHaveURL(origin + "/learn/jlpt-n4")
  assert.deepEqual(await savedGoals(page), [])
}

async function switchAccount(page) {
  await visit(page, "/onboarding")
  await expect(radio(page, /JLPT N4/)).toBeChecked()
  await page.getByText("JLPT N2", { exact: true }).click()
  await goal(page).fill("33")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(radio(page, /JLPT N1/)).toBeChecked()
  await expect(goal(page)).toHaveValue("7")
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(radio(page, /JLPT N4/)).toBeChecked()
  await expect(goal(page)).toHaveValue("15")
  assert.deepEqual(await savedGoals(page), [])
  assert.equal(
    await page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/me/settings")).length),
    3,
  )
}

async function memberShell(page) {
  await visit(page, "/dashboard")
  await expect(page.getByText("4/5 correct")).toHaveCount(4)
  const main = page.getByRole("main")
  const header = page.getByRole("banner")
  const y = await main.evaluate(async (area) => {
    const scrolled = new Promise((resolve) => area.addEventListener("scroll", resolve, { once: true }))
    area.scrollTop = 180
    if (area.scrollTop) await scrolled
    return area.scrollTop
  })
  assert.ok(y > 0)
  assert.equal((await header.boundingBox()).y, 0)
  const nav = page.getByRole("navigation", { name: "Study navigation" })
  await expect(link(nav, "Today")).toHaveAttribute("aria-current", "page")
  await link(nav, "Study").click()
  await expect(page).toHaveURL(origin + "/study")
  await expect(main).toHaveJSProperty("scrollTop", 0)
  await page.goBack()
  await expect(page).toHaveURL(origin + "/dashboard")
  await expect(main).toHaveJSProperty("scrollTop", y)
  await page.locator("main a[href='/onboarding']").click()
  await expect(radio(page, /JLPT N4/)).toBeChecked()
  await expect(main).toHaveJSProperty("scrollTop", 0)
}

async function tour(page, { plan }) {
  if (plan === "free" && page.viewportSize().width < 640)
    await page.setViewportSize({ width: 320, height: 640 })
  await visit(page, "/")
  await link(page, "Take a tour").click()
  const aside = page.getByRole("complementary", { name: "Guided tour" })
  const highlighted = page.locator("[data-touring=true]")
  const activities = [
    "words",
    "kanji",
    "grammar",
    "reading",
    "chat",
    "word-builder",
    "drawing",
    "agent",
    "speech",
    "companion-study",
  ]
  const targets = [
    "hero-section",
    "lessons",
    "study-hub-header",
    ...activities.map((name) => "study-card-" + name),
  ]
  if (plan === "free") targets.push("pricing-table-section")
  for (const [index, target] of targets.entries()) {
    await expect(aside).toContainText(index + 1 + " / " + targets.length)
    await expect(highlighted).toHaveAttribute("id", target)
    await expect(highlighted).toBeInViewport()
    if (target === "pricing-table-section") {
      await expect(highlighted.getByRole("heading", { name: "Compare plans" })).toBeInViewport({ ratio: 1 })
      await expect(highlighted.getByRole("heading", { name: "Basic" })).toBeInViewport({ ratio: 1 })
      const frame = await highlighted.evaluate((section) => {
        const { outlineOffset, outlineWidth } = getComputedStyle(section)
        const { left, right } = section.getBoundingClientRect()
        const gap = parseFloat(outlineOffset)
        const edge = gap + parseFloat(outlineWidth)
        return { gap, left: left - edge, right: document.documentElement.clientWidth - right - edge }
      })
      assert.ok(frame.gap > 0 && frame.left >= 0 && frame.right >= 0, JSON.stringify(frame))
      await expect(highlighted).toContainText("Limited conversation practice")
      await expect(highlighted).toContainText("Vocabulary and kanji flashcards")
      await expect(highlighted).toContainText("Additional lessons")
    }
    if (index === 1) {
      await link(page, "Previous step").click()
      await expect(highlighted).toHaveAttribute("id", "hero-section")
      await link(page, "Next").click()
    }
    if (index === 2) await inspect(page, "body")
    await link(page, index === targets.length - 1 ? "Finish tour" : "Next").click()
  }
  await expect(aside).toHaveCount(0)
  await expect(highlighted).toHaveCount(0)
  await expect(page).toHaveURL(origin + (plan === "free" ? "/pricing" : "/study"))
}

async function filteredTour(page) {
  await visit(page, "/study?tour=tools")
  await button(page, "Get help").click()
  await link(page, "Next").click()
  await expect(page.locator("[data-touring=true]")).toHaveAttribute("id", "study-card-words")
  await link(page, "Skip tour").click()
  await expect(page).toHaveURL(origin + "/study")
  await expect(page.locator("[data-touring=true]")).toHaveCount(0)
}

function offer(name, features) {
  return {
    id: name,
    name,
    publiclyVisible: true,
    forPayerType: "user",
    isRecurring: true,
    fee: { amount: 500, amountFormatted: "5.00", currencySymbol: "$", currency: "USD" },
    features: features.map((title) => ({ id: title, name: title })),
  }
}

export const onboardingCases = [
  ["member navigation, fixed header and history", {}, memberShell],
  ["learner switch clears unsaved goals and the previous cache", {}, switchAccount],
  ["saving a JLPT goal after a failed request", { failGoal: true }, saveGoal],
  ["failed goal load, retry and skip", { failPreferences: true }, skipSetup],
  [
    "first hiragana lesson through dashboard",
    { firstVisit: true, plan: "free", alternateLevel: 5 },
    beginner,
  ],
  [
    "public JLPT lesson through sign-up and dashboard",
    { firstVisit: true, plan: "visitor", alternateLevel: 3 },
    lessonSignup,
  ],
  ["free lesson completion with storage unavailable", {}, lessonWithoutStorage],
  ["new course after completing another public lesson", {}, changeCourse],
  [
    "free guided tour through plans",
    {
      plan: "free",
      offers: [
        offer("Basic", ["Grammar Practice", "Word & Kanji Flash card", "Companian Study limited"]),
        offer("Pro", ["All Basic Features", "Unlimited Companion study", "Additional lessons"]),
      ],
    },
    tour,
  ],
  ["paid guided tour through study tools", { plan: "pro" }, tour],
  ["guided tour after changing study filters", {}, filteredTour],
]
