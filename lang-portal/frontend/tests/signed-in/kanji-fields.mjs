import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, visit } from "./browser.mjs"

const practiceCards = [
  {
    id: 901,
    question: { character: "千" },
    correct_index: 2,
    options: [
      { onyomi: "ホク", kunyomi: "きた", meanings: "north" },
      { onyomi: "ゴ", kunyomi: "いつ", meanings: "five" },
      { onyomi: "セン", kunyomi: "ち", meanings: "thousand" },
      { onyomi: "ロク", kunyomi: "む", meanings: "six" },
    ],
  },
]
const answerFields = [
  ["On’yomi", "onyomi", "セン"],
  ["Kun’yomi", "kunyomi", "ち"],
  ["Meaning", "english", "thousand"],
]

async function checkKanjiFields(page, theme) {
  await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme)
  for (const [field, key, answer] of [...answerFields, [null, null, "セン · thousand"]]) {
    await visit(page, "/study/kanji")
    await expect(page.locator("html")).toHaveClass(theme)
    const options = page.locator("summary").filter({ hasText: "Practice options" })
    await options.press("Enter")
    if (field) {
      const shortcut = button(page, field)
      await shortcut.press("Space")
      await expect(shortcut).toBeFocused()
      await expect(shortcut).toHaveAttribute("aria-pressed", "true")
      for (const [label] of answerFields) {
        await expect(page.getByLabel(label)).toHaveValue(label === field ? "ask" : "hide")
      }
    } else {
      await page.getByLabel("On’yomi").selectOption("ask")
      await page.getByLabel("Meaning").selectOption("ask")
      await expect(page.getByText(/Each choice combines On’yomi and Meaning/)).toBeVisible()
      await inspect(page)
    }
    await expect(page.getByLabel("Character")).toHaveValue("show")
    await button(page, "Start practice").press("Enter")
    const choices = page.getByRole("list", { name: "Answer choices" })
    await expect(choices.getByRole("button").nth(2)).toContainText(answer)
    await choices.getByRole("button").nth(2).press("Enter")
    await expect(page.getByRole("status").filter({ hasText: "Correct" })).toBeVisible()
    const config = await page.evaluate(
      () => window.calls.find((call) => call.path === "/api/flashcards/start").body,
    )
    assert.equal(config.shuffle_options, true)
    assert.deepEqual(
      Object.entries(config.kanji_options)
        .filter(([name, enabled]) => name.startsWith("ask_for_") && enabled)
        .map(([name]) => name),
      field ? ["ask_for_" + key] : ["ask_for_onyomi", "ask_for_english"],
    )
  }
}

export const kanjiFieldsCases = ["light", "dark"].map((theme) => [
  "Kanji answer fields and combined matching with a keyboard in " + theme + " mode",
  { practiceCards },
  (page) => checkKanjiFields(page, theme),
])
