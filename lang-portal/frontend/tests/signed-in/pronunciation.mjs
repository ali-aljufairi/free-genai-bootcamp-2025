import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, visit } from "./browser.mjs"

export async function pronunciation(page) {
  await page.addInitScript(() => {
    const original = window.fetch
    window.spoken = []
    window.requests = []
    window.fetch = async (input, options) => {
      if (input !== "/api/pronunciation") return original(input, options)
      window.requests.push(JSON.parse(options.body))
      if (window.requests.length === 1)
        return new Response("fixture", { headers: { "Content-Type": "audio/wav" } })
      if (window.requests.length === 2) return new Response(null, { status: 502 })
      return new Promise((_, reject) =>
        options.signal.addEventListener("abort", () => {
          window.cancelled = true
          reject(options.signal.reason)
        }),
      )
    }
    window.Audio = class {
      constructor(src) {
        this.src = src
      }
      play() {
        window.played = this.src
        this.onplaying()
      }
      pause() {}
    }
    window.speechSynthesis.speak = (speech) => {
      window.spoken.push([speech.text, speech.lang])
      speech.onend()
    }
  })
  await visit(page, "/settings/learning")
  const toggle = page.getByRole("switch", { name: "Try OpenAI pronunciation" })
  await expect(toggle).not.toBeChecked()
  await expect(toggle).toHaveAccessibleDescription(/AI-generated speech/)
  await toggle.press("Space")
  await expect(toggle).toBeChecked()
  await inspect(page)

  await visit(page, "/grammar/71")
  const play = button(page, "Play audio").first()
  await expect(play).toHaveAccessibleDescription("AI-generated pronunciation by OpenAI")
  await play.press("Enter")
  await expect.poll(() => page.evaluate(() => window.played)).toMatch(/^blob:/)
  assert.deepEqual(await page.evaluate(() => window.requests), [{ text: "山です。" }])
  await button(page, "Stop audio").click()
  await play.click()
  await expect(page.getByText("Using your device voice")).toBeVisible()
  assert.deepEqual(await page.evaluate(() => window.spoken), [["山です。", "ja-JP"]])
  await play.click()
  await button(page, "Stop audio").click()
  await expect.poll(() => page.evaluate(() => window.cancelled)).toBe(true)
  assert.equal(await page.evaluate(() => window.spoken.length), 1)

  await visit(page, "/settings/learning")
  await expect(toggle).toBeChecked()
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(toggle).not.toBeChecked()
}
