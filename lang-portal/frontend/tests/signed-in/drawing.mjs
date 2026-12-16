import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, origin, tab, visit } from "./browser.mjs"

const kanji = {
  id: 1,
  character: "一",
  meanings: ["one"],
  stroke_count: 1,
  strokes_svg: '<svg><path d="M10 54 L92 53"/></svg>',
}
const panel = (page) => page.getByRole("tabpanel")

async function draw(page) {
  const canvas = panel(page).locator("canvas")
  await canvas.scrollIntoViewIfNeeded()
  const { x, y, width, height } = await canvas.boundingBox()
  await page.mouse.move(x + width * 0.2, y + height * 0.5)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.8, y + height * 0.48, { steps: 10 })
  await page.mouse.up()
  await button(page, "Check writing").click()
}

async function inconclusive(page) {
  const uploads = []
  await page.route(origin + "/api/writing/kanji/feedback", (route) => {
    uploads.push(route.request().postDataJSON())
    const data =
      uploads.length === 1
        ? {
            detection_mode: "no_cjk_detected",
            accuracy: 15,
            grade: "C",
            recognized_text: "",
            feedback: "Keep practicing!",
          }
        : {
            detection_mode: "exact_match",
            accuracy: 100,
            grade: "S",
            recognized_text: "一",
            feedback: "Excellent stroke accuracy!",
            stroke_order_correct: true,
          }
    return route.fulfill({ json: { kanji_id: 1, character: "一", ...data } })
  })
  await visit(page, "/study/drawing/practice")
  await draw(page)
  await expect(panel(page)).toContainText("No clear reading")
  await expect(panel(page)).not.toContainText(/Grade|%|Keep practicing/)
  await expect(button(page, "Retry check")).toBeInViewport({ ratio: 1 })
  await button(page, "Retry check").click()
  await expect(panel(page)).toContainText("Reading matches")
  await expect(panel(page)).toContainText("Read as 一")
  await expect(panel(page)).not.toContainText(/Grade|%|accuracy|Excellent/)
  assert.equal(uploads.length, 2)
  assert.deepEqual(uploads[0], uploads[1])
  assert.equal(uploads[0].character, "一")
  assert.equal(uploads[0].kanji_id, 1)
  assert.ok(uploads[0].image.startsWith("iVBOR"))
}

async function readings(page) {
  let result
  await page.route(origin + "/api/writing/kanji/feedback", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: { feedback: "Perfect stroke order!", grade: "A", accuracy: 88, ...result },
      },
    }),
  )
  await visit(page, "/study/drawing/practice")
  for (const [response, message] of [
    [{ detection_mode: "empty_canvas" }, "too little ink"],
    [{ recognized_text: "ー" }, "No clear reading"],
    [{ detection_mode: "contains_target", recognized_text: "十一" }, "More than one character"],
    [{ transcription: "二" }, "Read as 二"],
    [{ character: "二", recognized_text: "一" }, "Your drawing is still here"],
  ]) {
    result = response
    await draw(page)
    await expect(panel(page)).toContainText(message)
    await expect(panel(page)).not.toContainText(/Grade|%|Perfect|Reading matches/)
    await button(page, "Clear").click()
    await expect(button(page, "Check writing")).toBeDisabled()
  }
}

async function longerText(page) {
  await page.route(origin + "/api/writing/feedback-*", (route) => {
    const { target_word, target_sentence } = route.request().postDataJSON()
    const target = target_word ?? target_sentence
    return route.fulfill({
      json: { target, transcription: target, grade: "A", feedback: "The text matches." },
    })
  })
  await visit(page, "/study/drawing/practice")
  for (const [name, text] of [
    ["word", "二"],
    ["sentence", "二つです。"],
  ]) {
    await tab(page, name).click()
    await draw(page)
    await expect(panel(page)).toContainText("Grade A")
    await expect(panel(page)).toContainText(text)
    await expect(panel(page)).toContainText("The text matches.")
  }
}

export const drawingCases = [
  ["kanji OCR retry preserves ink and reports a reading without a grade", { kanji }, inconclusive],
  ["kanji OCR separates blank, multiple, different and mismatched responses", { kanji }, readings],
  ["word and sentence handwriting keep their own feedback", { kanji }, longerText],
]
