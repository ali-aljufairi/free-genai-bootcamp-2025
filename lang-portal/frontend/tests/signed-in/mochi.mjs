import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, tab, visit } from "./browser.mjs"

const launcher = (page) => button(page, "Ask Mochi")
const wardrobe = (page) => page.locator("#coach")
const preview = (page) => wardrobe(page).getByRole("img", { name: /^Mochi wearing / })
const save = (page) => button(wardrobe(page), "Save outfit")
const dashboard = (page) => button(page, "Open Mochi wardrobe")
const dashboardAvatar = (page) => page.getByRole("main").getByRole("img", { name: "Mochi, the cloud kitten" })
const message = (page) => wardrobe(page).getByRole("textbox", { name: "Message Mochi" })
const calls = (page, method) =>
  page.evaluate(
    (method) =>
      window.calls.filter((call) => call.method === method && call.path === "/api/langportal/mochi"),
    method,
  )

async function outfit(avatar, headwear, neckwear) {
  await expect(avatar).toBeVisible()
  await expect(avatar).toHaveAttribute("data-headwear", headwear)
  await expect(avatar).toHaveAttribute("data-neckwear", neckwear)
}

async function customize(page) {
  await launcher(page).click()
  await button(wardrobe(page), "Customize Mochi").click()
  await expect(wardrobe(page).getByRole("heading", { name: "Customize Mochi" })).toBeVisible()
}

async function freeOutfit(page) {
  await visit(page, "/dashboard")
  await expect.poll(() => calls(page, "get")).toHaveLength(1)
  const avatar = dashboardAvatar(page)
  await outfit(avatar, "none", "none")
  await launcher(page).press("Enter")
  await message(page).fill("練習しましょう。")
  await button(wardrobe(page), "Customize Mochi").press("Enter")
  await expect(tab(wardrobe(page), "Headwear")).toHaveAttribute("aria-selected", "true")
  await button(wardrobe(page), "Crown").click()
  await outfit(preview(page), "crown", "none")
  await expect(wardrobe(page)).toContainText("Crown unlocks at 100 points.")
  await expect(save(page)).toBeDisabled()
  await button(wardrobe(page), "Captain").click()
  await tab(wardrobe(page), "Headwear").press("ArrowRight")
  await expect(tab(wardrobe(page), "Neckwear")).toBeFocused()
  await button(wardrobe(page), "Headphones").click()
  await outfit(preview(page), "captain", "headphones")
  await expect(save(page)).toBeDisabled()
  await button(wardrobe(page), "Bow").click()
  await outfit(preview(page), "captain", "bow")
  await outfit(avatar, "none", "none")
  assert.deepEqual(await calls(page, "put"), [])
  await inspect(page, "#coach")
  await save(page).click()
  await outfit(avatar, "captain", "bow")
  await expect(wardrobe(page)).toContainText("Outfit saved.")
  await expect(wardrobe(page).getByText("20 points", { exact: true })).toBeVisible()
  assert.deepEqual(
    (await calls(page, "put")).map((call) => call.patch),
    [{ headwear: "captain", neckwear: "bow" }],
  )
  await button(wardrobe(page), "Back to chat").click()
  await expect(message(page)).toHaveValue("練習しましょう。")
  await button(wardrobe(page), "Close Ask Mochi").click()
  await outfit(launcher(page).locator("[data-mochi]"), "captain", "bow")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await outfit(avatar, "none", "none")
  await dashboard(page).click()
  await button(wardrobe(page), "Captain").click()
  await expect(save(page)).toBeDisabled()
  await button(wardrobe(page), "Sakura").click()
  await save(page).click()
  await outfit(avatar, "sakura", "none")
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(wardrobe(page)).toBeHidden()
  await outfit(avatar, "captain", "bow")
}

async function retryOutfit(page) {
  await visit(page, "/dashboard")
  const avatar = dashboardAvatar(page)
  await dashboard(page).click()
  await button(wardrobe(page), "Sakura").click()
  await tab(wardrobe(page), "Neckwear").click()
  await button(wardrobe(page), "Scarf").click()
  await save(page).click()
  await expect(wardrobe(page).getByRole("alert")).toBeVisible()
  await outfit(avatar, "none", "none")
  await outfit(preview(page), "sakura", "scarf")
  await save(page).click()
  await outfit(avatar, "sakura", "scarf")
  const patch = { headwear: "sakura", neckwear: "scarf" }
  assert.deepEqual(
    (await calls(page, "put")).map((call) => call.patch),
    [patch, patch],
  )
  await expect(wardrobe(page).getByRole("alert")).toHaveCount(0)
  await tab(wardrobe(page), "Neckwear").click()
  await button(wardrobe(page), "None").click()
  await save(page).click()
  await outfit(avatar, "sakura", "none")
}

async function retryWardrobe(page) {
  await visit(page, "/dashboard")
  await customize(page)
  await expect(wardrobe(page).getByRole("alert")).toContainText("Couldn’t load your wardrobe")
  await expect(save(page)).toHaveCount(0)
  await button(wardrobe(page), "Try again").click()
  await expect(wardrobe(page)).toContainText("Everything unlocked!")
  await button(wardrobe(page), "Crown").click()
  await expect(save(page)).toBeEnabled()
  await button(wardrobe(page), "Back to chat").click()
  await expect(message(page)).toBeFocused()
  await outfit(dashboardAvatar(page), "none", "none")
  assert.deepEqual(await calls(page, "put"), [])
}

async function rewardAfterGrade(page) {
  await visit(page, "/srs-review/grammar")
  await customize(page)
  await button(wardrobe(page), "Captain").click()
  await expect(save(page)).toBeDisabled()
  await button(wardrobe(page), "Close Ask Mochi").click()
  await button(page, "Start review").click()
  await page.getByRole("heading", { name: /青いです/ }).press("2")
  await expect(page.getByText("Correct!", { exact: true })).toBeVisible()
  const before = (await calls(page, "get")).length
  await page.evaluate(() => {
    window.scenario.mochiPoints = 20
  })
  await button(page, "Save and finish").click()
  await expect(page.getByText("1 of 1 correct")).toBeVisible()
  await expect.poll(async () => (await calls(page, "get")).length).toBeGreaterThan(before)
  await button(page, "+2 Mochi points").click()
  await expect(wardrobe(page).getByText("20 points", { exact: true })).toBeVisible()
  await button(wardrobe(page), "Captain").click()
  await expect(save(page)).toBeEnabled()
  assert.deepEqual(await calls(page, "put"), [])
}

export const outfitCases = [
  [
    "Mochi previews locked items, saves free learner outfits and isolates accounts",
    { plan: "free", mochiPoints: 20 },
    freeOutfit,
  ],
  [
    "Mochi keeps the previous outfit on failure and retries both slots",
    { mochiPoints: 40, failOutfit: true },
    retryOutfit,
  ],
  [
    "Mochi retries a wardrobe load and discards an unsaved preview",
    { mochiPoints: 100, failWardrobe: true },
    retryWardrobe,
  ],
  ["Mochi refreshes rewards after a correct review is saved", { mochiPoints: 18 }, rewardAfterGrade],
]
