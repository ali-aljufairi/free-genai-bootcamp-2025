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
    [{ headwear: "captain", neckwear: "bow", friend: "none", scene: "none" }],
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
  const patch = { headwear: "sakura", neckwear: "scarf", friend: "none", scene: "none" }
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
  await expect(wardrobe(page)).toContainText("All milestones unlocked!")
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
  await button(page, "+1 Mochi point").click()
  await expect(wardrobe(page).getByText("20 points", { exact: true })).toBeVisible()
  await button(wardrobe(page), "Captain").click()
  await expect(save(page)).toBeEnabled()
  assert.deepEqual(await calls(page, "put"), [])
}

const wallet = (page) => page.getByLabel("Available points")
const charges = (page) =>
  page.evaluate(() =>
    window.calls.filter((c) => c.path === "/api/langportal/mochi/purchase").map((c) => c.body),
  )

async function browseStore(page) {
  if (page.viewportSize().width < 640) await page.setViewportSize({ width: 320, height: 640 })
  await visit(page, "/dashboard")
  await page.keyboard.press("Meta+k")
  const input = page.getByRole("combobox", { name: "Search destinations and activities" })
  await input.fill("shop")
  await expect(page.getByRole("option", { selected: true })).toHaveText("Mochi store")
  await input.press("Enter")
  await expect(wallet(page)).toHaveText("20 points")
  await inspect(page)
  await page.evaluate(() => {
    window.playback = []
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      for (const event of ["playing", "ended", "error"]) {
        this.addEventListener(event, () => window.playback.push([event, new URL(this.src).pathname]), {
          once: true,
        })
      }
      return play.call(this)
    }
    window.spoken = []
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text
      }
    }
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [
          { lang: "en-US", name: "Alex" },
          { lang: "ja-JP", name: "Kyoko" },
        ],
        speak: (utterance) => window.spoken.push([utterance.lang, utterance.text, utterance.voice?.name]),
        cancel: () => window.spoken.push("stop"),
      },
    })
  })
  await button(page, "Onigiri").click()
  await button(page, "Play audio").click()
  await expect
    .poll(() => page.evaluate(() => window.playback))
    .toEqual([
      ["playing", "/lessons/mochi-riceball.mp3"],
      ["ended", "/lessons/mochi-riceball.mp3"],
    ])
  await expect(button(page, "Play audio")).toBeVisible()
  assert.deepEqual(await page.evaluate(() => window.spoken), [])

  await page.route("**/lessons/mochi-sprout.mp3", (route) =>
    route.fulfill({ contentType: "audio/mpeg", body: "invalid recording" }),
  )
  await button(page, "Sprout").click()
  await button(page, "Play audio").click()
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual([["ja-JP", "め", "Kyoko"]])
  assert.deepEqual(await page.evaluate(() => window.playback.at(-1)), ["error", "/lessons/mochi-sprout.mp3"])
  await expect(button(page, "Stop audio")).toBeVisible()
  const products = page.locator("#catalog button")
  for (const [slot, length] of [
    ["Headwear", 8],
    ["Neckwear", 6],
    ["Friends", 6],
    ["Scenes", 6],
  ]) {
    await tab(page, slot).click()
    await expect(products).toHaveCount(length)
    for (const option of await products.all()) {
      await option.click()
      const name = await option.getAttribute("aria-label")
      await expect(option).toHaveAttribute("aria-pressed", "true")
      await expect(page.locator("main h2")).toHaveText(name)
      await expect(page.locator("main [lang=ja]")).not.toBeEmpty()
      await expect(page.getByRole("img", { name: "Mochi with " + name })).toBeVisible()
      await expect(option.locator("svg").first()).toBeVisible()
    }
  }
  assert.deepEqual(await page.evaluate(() => window.spoken), [["ja-JP", "め", "Kyoko"], "stop"])
  await expect(page.getByText("200 more points needed")).toBeVisible()
  await expect(page.getByRole("link", { name: "Earn points" })).toHaveAttribute("href", "/study/courses")
  await tab(page, "Scenes").press("ArrowRight")
  await expect(tab(page, "Headwear")).toBeFocused()
  await tab(page, "Headwear").press("End")
  await expect(tab(page, "Scenes")).toBeFocused()
  assert.deepEqual(await charges(page), [])
  assert.deepEqual(await calls(page, "put"), [])
}

async function purchase(page) {
  await visit(page, "/dashboard")
  await dashboard(page).click()
  await wardrobe(page).getByRole("link", { name: "Mochi store" }).click()
  await expect(wardrobe(page)).toBeHidden()
  await expect(wallet(page)).toHaveText("42 points")
  const buy = button(page, "Buy for 12 points")
  await buy.press("Enter")
  await expect(button(page, "Cancel")).toBeFocused()
  await expect(page.getByText("Spend 12 points? You’ll have 30 points left.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(buy).toBeFocused()
  await buy.click()
  await button(page, "Onigiri").click()
  await expect(button(page, "Confirm purchase")).toHaveCount(0)
  assert.deepEqual(await charges(page), [])
  await button(page, "Sprout").click()
  await buy.click()
  await button(page, "Confirm purchase").click()
  await expect(wallet(page)).toHaveText("30 points")
  await expect(launcher(page).locator("[data-mochi]")).toHaveAttribute("data-headwear", "none")
  await button(page, "Equip Sprout").click()
  await expect(button(page, "Remove Sprout")).toBeVisible()
  await tab(page, "Friends").click()
  await button(page, "Buy for 30 points").click()
  await expect(page.getByText("Spend 30 points? You’ll have 0 points left.")).toBeVisible()
  await button(page, "Confirm purchase").click()
  await button(page, "Equip Chick").click()
  await expect(wallet(page)).toHaveText("0 points")
  const avatar = launcher(page).locator("[data-mochi]")
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  await button(page, "Wardrobe").click()
  await tab(wardrobe(page), "Neckwear").click()
  await button(wardrobe(page), "Scarf").click()
  await save(page).click()
  await expect(wardrobe(page)).toContainText("Outfit saved.")
  await button(wardrobe(page), "Close Ask Mochi").click()
  await outfit(avatar, "sprout", "scarf")
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  await button(page, "Remove Chick").click()
  await expect(avatar).toHaveAttribute("data-friend", "none")
  await button(page, "Equip Chick").click()
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  assert.deepEqual(await charges(page), [{ item_id: "sprout" }, { item_id: "chick" }])
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(page.getByText("12 more points needed")).toBeVisible()
  await outfit(avatar, "none", "none")
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(button(page, "Remove Sprout")).toBeVisible()
  await outfit(avatar, "sprout", "scarf")
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  await inspect(page)
}

async function retryPurchase(page) {
  await visit(page, "/store")
  const buy = button(page, "Buy for 12 points")
  await buy.click()
  await button(page, "Confirm purchase").click()
  await expect(page.getByRole("alert")).toContainText("Couldn’t confirm")
  await expect(wallet(page)).toHaveText("13 points")
  await buy.click()
  await button(page, "Confirm purchase").click()
  await expect(wallet(page)).toHaveText("1 point")
  await button(page, "Equip Sprout").click()
  await expect(page.getByRole("alert")).toContainText("Couldn’t save")
  await expect(launcher(page).locator("[data-mochi]")).toHaveAttribute("data-headwear", "none")
  await button(page, "Equip Sprout").click()
  await expect(button(page, "Remove Sprout")).toBeVisible()
  await expect(wallet(page)).toHaveText("1 point")
  assert.deepEqual(await charges(page), [{ item_id: "sprout" }, { item_id: "sprout" }])
}

async function scenes(page) {
  await visit(page, "/dashboard")
  await dashboard(page).click()
  await tab(wardrobe(page), "Scenes").click()
  await wardrobe(page).getByRole("link", { name: "Browse scenes" }).click()
  await expect(tab(page, "Scenes")).toHaveAttribute("aria-selected", "true")
  await expect(wallet(page)).toHaveText("55 points")
  await tab(page, "Friends").click()
  await button(page, "Wardrobe").click()
  await tab(wardrobe(page), "Scenes").click()
  await wardrobe(page).getByRole("link", { name: "Browse scenes" }).click()
  await expect(tab(page, "Scenes")).toHaveAttribute("aria-selected", "true")
  await page.goBack()
  await expect(tab(page, "Friends")).toHaveAttribute("aria-selected", "true")
  await tab(page, "Scenes").click()
  await inspect(page)
  await button(page, "Buy for 25 points").click()
  await button(page, "Confirm purchase").click()
  await button(page, "Equip Mt. Fuji").click()
  await expect(button(page, "Remove Mt. Fuji")).toBeVisible()
  await tab(page, "Friends").click()
  await button(page, "Buy for 30 points").click()
  await button(page, "Confirm purchase").click()
  await button(page, "Equip Chick").click()
  await expect(button(page, "Remove Chick")).toBeVisible()
  await expect(wallet(page)).toHaveText("0 points")
  await page.goBack()
  const avatar = dashboardAvatar(page)
  await expect(avatar).toHaveAttribute("data-scene", "fuji")
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  await dashboard(page).click()
  await button(wardrobe(page), "Captain").click()
  await tab(wardrobe(page), "Neckwear").click()
  await button(wardrobe(page), "Scarf").click()
  await tab(wardrobe(page), "Scenes").click()
  await expect(button(wardrobe(page), "Mt. Fuji")).toHaveAttribute("aria-pressed", "true")
  await expect(preview(page)).toHaveAttribute("data-scene", "fuji")
  await save(page).click()
  await outfit(avatar, "captain", "scarf")
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  await expect(avatar).toHaveAttribute("data-scene", "fuji")
  await button(wardrobe(page), "None").click()
  await expect(avatar).toHaveAttribute("data-scene", "fuji")
  await save(page).click()
  await expect(avatar).not.toHaveAttribute("data-scene")
  await expect(avatar).toHaveAttribute("data-friend", "chick")
  await outfit(avatar, "captain", "scarf")
  await button(wardrobe(page), "Mt. Fuji").click()
  await save(page).click()
  await expect(avatar).toHaveAttribute("data-scene", "fuji")
  assert.deepEqual(await charges(page), [{ item_id: "fuji" }, { item_id: "chick" }])
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(avatar).not.toHaveAttribute("data-scene")
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(avatar).toHaveAttribute("data-scene", "fuji")
}

async function legacyOutfit(page) {
  await visit(page, "/store?category=scene")
  await expect(tab(page, "Headwear")).toHaveAttribute("aria-selected", "true")
  await expect(tab(page, "Scenes")).toHaveCount(0)
  await button(page, "Wardrobe").click()
  await button(wardrobe(page), "Sakura").click()
  await save(page).click()
  await expect(wardrobe(page)).toContainText("Outfit saved.")
  assert.deepEqual(
    (await calls(page, "put")).map((call) => call.patch),
    [{ headwear: "sakura", neckwear: "none", friend: "none" }],
  )
}

export const outfitCases = [
  [
    "Mochi scenes combine with a whole outfit and stay with one learner",
    { plan: "free", mochiPoints: 55 },
    scenes,
  ],
  ["Older wardrobes keep all three slots working before scenes arrive", { legacyMochi: true }, legacyOutfit],
  [
    "Mochi store previews all 26 items, reads Japanese and charges nothing for browsing",
    { plan: "free", mochiPoints: 20 },
    browseStore,
  ],
  [
    "Mochi store separates purchase from equip and keeps milestones after spending the balance",
    { plan: "free", mochiPoints: 42 },
    purchase,
  ],
  [
    "Mochi store recovers from failed purchases and outfit saves",
    { mochiPoints: 13, failPurchase: true, failOutfit: true },
    retryPurchase,
  ],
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
  ["Mochi refreshes rewards after a correct review is saved", { mochiPoints: 19 }, rewardAfterGrade],
]
