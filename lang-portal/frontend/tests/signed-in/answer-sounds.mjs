import { expect } from "@playwright/test"
import { renderStudySound } from "../../lib/study-sounds.ts"
import { button, visit } from "./browser.mjs"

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
  await heard("wrong")
  await button(page, "Save and finish").click()
  await expect(button(page, "Retry save")).toBeVisible()
  await heard("wrong")
}

export const answerSoundCases = [
  ["intro lesson distinguishes a mistake, a retry and correction", { plan: "visitor" }, lesson],
  ["a missed review plays once and a save failure stays silent", { failSave: true }, review],
]
