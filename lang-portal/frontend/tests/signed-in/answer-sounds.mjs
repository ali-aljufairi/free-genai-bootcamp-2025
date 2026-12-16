import { expect } from "@playwright/test"
import { renderStudySound } from "../../lib/study-sounds.ts"
import { button, origin, tab, visit } from "./browser.mjs"

async function listen(page) {
  await page.addInitScript(() => {
    const play = AudioBufferSourceNode.prototype.start
    window.studyPhrases = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.studyPhrases.push(this.buffer.length)
      return play.apply(this, args)
    }
  })
  return (...names) =>
    expect
      .poll(() => page.evaluate(() => window.studyPhrases))
      .toEqual(names.map((name) => renderStudySound(name).length))
}

async function lesson(page) {
  const heard = await listen(page)
  await visit(page, "/learn/hiragana")
  await button(page, "Test yourself").click()
  await button(page, "i").click()
  await heard("wrong")
  await button(page, "e").click()
  await heard("wrong", "retry")
  await button(page, "a").click()
  await heard("wrong", "retry", "correct")
}

async function review(page) {
  const heard = await listen(page)
  await visit(page, "/srs-review/grammar")
  await button(page, "Start review").click()
  await page.getByRole("heading", { name: /青いです/ }).press("1")
  await expect(page.getByText("The answer is が.")).toBeVisible()
  await heard("start", "wrong")
  await button(page, "Save and finish").click()
  await expect(button(page, "Retry save")).toBeVisible()
  await heard("start", "wrong", "error")
  await button(page, "Retry save").click()
  await expect(page.getByText("0 of 1 correct")).toBeVisible()
  await heard("start", "wrong", "error", "complete")
}

async function store(page) {
  const heard = await listen(page)
  await visit(page, "/store")
  const buy = button(page, "Buy for 12 points")
  const confirm = button(page, "Confirm purchase")
  const equip = button(page, "Equip Sprout")
  await buy.click()
  await button(page, "Cancel").click()
  await heard()
  await buy.click()
  await confirm.click()
  await expect(page.getByRole("alert")).toContainText("Couldn’t confirm")
  await heard("error")
  await buy.click()
  await confirm.click()
  await expect(equip).toBeVisible()
  await heard("error", "purchase")
  await equip.click()
  await expect(page.getByRole("alert")).toContainText("Couldn’t save")
  await heard("error", "purchase", "error")
  await equip.click()
  await expect(button(page, "Remove Sprout")).toBeVisible()
  await heard("error", "purchase", "error", "equip")
}

async function quietStore(page) {
  const heard = await listen(page)
  await visit(page, "/store")
  await page.evaluate(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.loop = true
      window.pronunciation = this
      return play.call(this)
    }
  })
  await button(page, "Play audio").click()
  await expect.poll(() => page.evaluate(() => window.pronunciation?.currentTime ?? 0)).toBeGreaterThan(0)
  const stop = button(page, "Stop audio")
  await expect(stop).toBeVisible()
  await button(page, "Buy for 12 points").click()
  await button(page, "Confirm purchase").click()
  await expect(button(page, "Equip Sprout")).toBeVisible()
  await heard()
  await stop.click()
  await expect.poll(() => page.evaluate(() => window.pronunciation.paused)).toBe(true)
  await button(page, "Equip Sprout").click()
  await heard("equip")
  await page.getByRole("banner").getByRole("switch", { name: "Study sounds" }).click()
  await button(page, "Remove Sprout").click()
  await expect(button(page, "Equip Sprout")).toBeVisible()
  await heard("equip")
}

async function coach(page) {
  const heard = await listen(page)
  const replies = [
    [{ type: "error", text: "Couldn’t finish this reply." }],
    [
      { type: "delta", text: "猫は" },
      { type: "delta", text: "ねこです。" },
      { type: "done", links: [] },
    ],
  ]
  await page.route(origin + "/api/coach", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body:
        replies
          .shift()
          .map((event) => JSON.stringify(event))
          .join("\n") + "\n",
    }),
  )
  await visit(page, "/dashboard")
  await button(page, "Ask Mochi").click()
  await page.getByRole("textbox", { name: "Message Mochi" }).fill("How do you read 猫?")
  await button(page, "Send message").click()
  await expect(page.getByRole("alert")).toHaveText("Couldn’t finish this reply.")
  await heard("error")
  await button(page, "Retry").click()
  await expect(page.getByRole("paragraph").filter({ hasText: "猫はねこです。" })).toBeVisible()
  await heard("error", "message")
}

async function toast(page) {
  const heard = await listen(page)
  await visit(page, "/groups")
  await button(page, "Clear favorite group · Favorites").click()
  await expect(page.getByText("Favorite group cleared")).toBeVisible()
  await heard("notification")
  await button(page, "Close toast").click()
  await expect(page.getByText("Favorite group cleared")).toHaveCount(0)
  await heard("notification")
}

async function settings(page) {
  const heard = await listen(page)
  await visit(page, "/settings")
  await page.getByLabel("Display name").fill("Haru")
  await button(page, "Save").click()
  await expect(page.getByText("Name saved.")).toBeVisible()
  await heard("saved")
  await tab(page, "Learning").click()
  await page.getByLabel("Daily review target").fill("20")
  await button(page, "Save changes").click()
  await expect(page.getByText("Couldn’t save your changes. Please try again.")).toBeVisible()
  await heard("saved", "error")
  await button(page, "Save changes").click()
  await expect(page.getByText("Changes saved.")).toBeVisible()
  await heard("saved", "error", "saved")
}

async function unlock(page) {
  const heard = await listen(page)
  await visit(page, "/settings/billing")
  await page.getByRole("textbox", { name: "Trial code" }).fill("2345-6789-ABCD-EFGH-JKLM-NPQR-STUV-WXYZ")
  await button(page, "Redeem code").click()
  await expect(page.locator("#trial")).toContainText("Your Pro trial is active")
  await heard("unlock")
}

export const answerSoundCases = [
  ["intro lesson distinguishes a mistake, a retry and correction", { plan: "visitor" }, lesson],
  ["a missed review, failed save and successful retry have distinct cues", { failSave: true }, review],
  [
    "store cues distinguish failed purchases and saves from success",
    { failPurchase: true, failOutfit: true },
    store,
  ],
  ["pronunciation and mute silence store feedback", {}, quietStore],
  ["Mochi signals a failed reply then one message after a streamed retry", {}, coach],
  ["a new toast plays once and dismissal stays silent", {}, toast],
  ["account and study preferences only confirm a successful save", { failGoal: true }, settings],
  ["trial activation plays the unlock cue", { plan: "free" }, unlock],
]
