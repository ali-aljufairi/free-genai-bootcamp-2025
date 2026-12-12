import { setupClerkTestingToken } from "@clerk/testing/playwright"
import { test, expect } from "@playwright/test"

test.beforeEach(async ({ page }) => {
  await setupClerkTestingToken({ page })
})

test("a signed-out learner can return to a protected study link", async ({ page }) => {
  const destination = "/dashboard?view=calendar"
  await page.goto(destination + "&_rsc=transition")
  await expect(page).toHaveURL(
    (url) => url.pathname === "/sign-in" && url.searchParams.get("redirect_url") === destination,
  )
  const navigation = page.getByRole("navigation", { name: "Account access" })
  await navigation.getByRole("link", { name: "Sign up" }).click()
  await expect(page).toHaveURL(
    (url) => url.pathname === "/sign-up" && url.searchParams.get("redirect_url") === destination,
  )
})

for (const [path, label] of [
  ["/sign-in", "Sign in"],
  ["/sign-up", "Sign up"],
]) {
  test(label + " loads an active Clerk form", async ({ page }) => {
    await page.goto(path)
    const tabs = page.getByRole("navigation", { name: "Account access" })
    await expect(tabs.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page")
    await expect(page.locator(".cl-rootBox").first()).toBeVisible()
    await expect(page.locator(".cl-rootBox").getByRole("button").first()).toBeVisible()
    for (const provider of ["google", "github"]) {
      const logo = page.locator(`.cl-socialButtonsProviderIcon__${provider}`)
      await expect(logo).toBeVisible()
      await expect(logo).toBeInViewport({ ratio: 1 })
      await expect(logo).toHaveCSS("width", "20px")
      await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
  })
}

test("health is public", async ({ page }) => {
  const response = await page.goto("/health")
  expect(response?.status()).toBe(200)
  await expect(page).toHaveURL("/health")
})

test("phone sign-in fits without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto("/sign-in")
  await expect(page.locator(".cl-rootBox").first()).toBeVisible()
  await expect(page.getByRole("link", { name: "Sorami home" })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test("Clerk leaves room for the Last used label and focus rings", async ({ page }) => {
  await page.goto("/sign-in")
  const card = page.locator(".cl-cardBox").first()
  await expect(card).toBeVisible()
  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(card).toHaveCSS("overflow", "visible")
    const hint = card.locator(".cl-lastAuthenticationStrategyBadge")
    if (await hint.count()) await expect(hint).toBeInViewport({ ratio: 1 })
  }
})
