import { randomUUID } from "node:crypto"
import { createClerkClient } from "@clerk/nextjs/server"
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright"
import { expect as baseExpect, test, type Page } from "@playwright/test"

const expect = baseExpect.configure({ timeout: 15_000 })

test.use({ trace: "off", video: "off", screenshot: "off" })

async function completePractice(page: Page, subject: string, length: number) {
  await page.goto("/study")
  await page.locator(`#study-card-${subject} a`).click()
  const main = page.getByRole("main")
  await main.getByLabel("Session length").selectOption(String(length))
  await main.getByRole("button", { name: "Start practice" }).click()
  for (let i = 0; i < length; i++) {
    if (subject === "reading") {
      await expect(main.locator('[lang="ja"] p[tabindex="-1"]')).toHaveText(/[ぁ-ゖァ-ヺ一-龯]/)
    }
    await main.locator("ol button:enabled").first().click()
    const next = i === length - 1 ? "Save and finish" : /Next card|Next question/
    await main.getByRole("button", { name: next }).click()
  }
  await expect(main.getByText("Session saved")).toBeVisible()
  const heading = await main.getByRole("heading", { level: 2 }).first().innerText()
  expect(heading).toMatch(new RegExp(`^\\d+ of ${length} correct$`))
  return heading.replace(" of ", "/")
}

async function playWordBuilder(page: Page, level: number) {
  await page.goto("/study/word-builder")
  const main = page.getByRole("main")
  await main.getByLabel("JLPT level").selectOption(String(level))
  const started = page.waitForResponse((r) => r.url().endsWith("/word-builder/start"))
  await main.getByRole("button", { name: "Start game" }).click()
  const response = await started
  expect(response.ok()).toBe(true)
  const { data } = await response.json()
  expect(data.kanji).toHaveLength(6)
  const word = data.valid_words.find((entry: { kanji: string }) => entry.kanji.length === 2)
  expect(word).toBeDefined()
  for (const character of word.kanji) {
    await main
      .getByRole("button", { name: new RegExp("^" + character) })
      .first()
      .click()
  }
  await expect(main.getByText("1 found", { exact: true })).toBeVisible()
  if (level === 5) {
    await main.getByRole("button", { name: "New kanji" }).click()
    await expect(main.getByText("New kanji ready.")).toBeVisible()
  }
  await main.getByRole("button", { name: "Finish game" }).click()
  await expect(main.getByText("Game saved")).toBeVisible()
}

test("a development learner can finish practice and return to saved scores", async ({ page, baseURL }) => {
  test.skip(
    process.env.SORAMI_TEST_LEARNER !== "1",
    "Requires disposable local services and Clerk development keys",
  )
  test.setTimeout(270_000)
  if (!baseURL || !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname))
    throw new Error("Requires local Sorami")
  const secretKey = process.env.CLERK_SECRET_KEY
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY
  if (!secretKey?.startsWith("sk_test_") || !publishableKey?.startsWith("pk_test_"))
    throw new Error("Use development keys only")
  const api = createClerkClient({ secretKey, publishableKey })
  if ((await api.instance.get()).environmentType !== "development")
    throw new Error("Requires a Clerk development instance")
  await setupClerkTestingToken({ page })
  await page.goto("/sign-in")
  await expect(page.locator(".cl-rootBox").first()).toBeVisible()
  const emailAddress = `sorami-qa-${randomUUID()}+clerk_test@example.com`
  const user = await api.users.createUser({
    emailAddress: [emailAddress],
    firstName: "Aki",
    lastName: "Sorami",
    skipPasswordRequirement: true,
    skipLegalChecks: true,
    publicMetadata: { subscription_plan: "pro" },
  })
  try {
    await clerk.signIn({ page, emailAddress })
    await page.goto("/study")
    await expect(page.locator("[data-study-type]")).toHaveCount(10)
    await expect(page.getByText("Practice words", { exact: true })).toBeVisible()
    const scores = []
    for (const subject of ["words", "kanji", "grammar", "reading"]) {
      scores.unshift(
        await completePractice(page, subject, subject === "words" || subject === "kanji" ? 5 : 3),
      )
    }
    await page.goto("/dashboard")
    await page.reload()
    await expect(page.locator("#activity-list li")).toContainText(scores)
    const main = page.getByRole("main")
    const activities = {
      drawing: main.locator("canvas"),
      chat: main.getByLabel("Tutor mode"),
      agent: main.getByLabel(/Learning goal/),
      speech: main.getByRole("button", { name: "Start recording" }),
      "companion-study": main.getByText("Choose a scenario"),
    }
    for (const [activity, control] of Object.entries(activities)) {
      await page.goto("/study")
      await page.locator(`#study-card-${activity} button:not([aria-pressed])`).click()
      await expect(control).toBeVisible()
    }
    for (const level of [5, 4, 3, 2, 1]) await playWordBuilder(page, level)
  } finally {
    await api.users.deleteUser(user.id)
  }
})
