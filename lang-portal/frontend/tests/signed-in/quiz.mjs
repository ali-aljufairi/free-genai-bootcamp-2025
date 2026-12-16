import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { origin, button, link, inspect, visit } from "./browser.mjs"

const path = "/study/quiz/quiz-491"
const request = { method: "post", path: "/api/quiz-gen/quiz/generate", body: { level: 5, num_questions: 3 } }
const posts = (page) =>
  page.evaluate(() =>
    window.calls.filter((call) => call.method === "post" && call.path !== "/api/langportal/furigana"),
  )

function question(question, grammar_point, explanation, correct) {
  const choices = ["を", "が", "に", "で"].map((text) => ({ text, is_correct: text === correct }))
  return { question, grammar_point, explanation, choices }
}

const questions = [
  question("空（　）青いです。", "Subject marker", "が marks the subject.", "が"),
  question("パン（　）食べます。", "Object marker", "を marks the direct object.", "を"),
  question("七時（　）起きます。", "Time marker", "に marks a specific time.", "に"),
]
const quiz = { level: "N5", num_questions: 3, quiz: { level: "N5", questions } }
const invalid = {
  ...quiz,
  quiz: {
    ...quiz.quiz,
    questions: [
      questions[0],
      { ...questions[1], choices: questions[1].choices.map((choice) => ({ ...choice, is_correct: false })) },
      questions[2],
    ],
  },
}

async function open(page) {
  await visit(page, path)
  await expect(page.getByRole("heading", { level: 1, name: "Quiz" })).toBeVisible()
  await expect(link(page, "Study activities")).toHaveAttribute("href", "/study")
  await expect(page.getByRole("combobox", { name: "Questions", exact: true })).toHaveValue("3")
  const level = page.getByRole("combobox", { name: "JLPT level", exact: true })
  await expect(level).toHaveValue("4")
  await level.selectOption("5")
  assert.deepEqual(await posts(page), [])
}

async function play(page) {
  await open(page)
  await inspect(page)
  const start = button(page, "Start quiz")
  const progress = page.getByRole("progressbar", { name: "Questions answered" })
  for (const [round, picks] of [
    [1, [2, 4, 3]],
    [2, [2, 1, 3]],
  ]) {
    await start.click()
    for (const [index, pick] of picks.entries()) {
      const { question, grammar_point, explanation } = questions[index]
      await expect(page.getByRole("heading", { name: question })).toBeFocused()
      await expect(progress).toHaveAttribute("value", String(index))
      await expect(page.getByText(explanation, { exact: false })).toHaveCount(0)
      const option = page.locator("main ol button").nth(pick - 1)
      if (page.viewportSize().width < 640) await option.tap()
      else {
        await option.focus()
        await page.keyboard.press(String(pick))
      }
      const feedback = page.getByRole("status").filter({ hasText: grammar_point })
      await expect(feedback).toContainText(explanation)
      await expect(feedback).toContainText(pick === 4 ? "The answer is を." : "Correct!")
      await expect(option).toHaveAttribute("aria-disabled", "true")
      await expect(progress).toHaveAttribute("value", String(index + 1))
      const next = button(page, index === 2 ? "See score" : "Next question")
      await expect(option).toBeFocused()
      if (index === 1 && round === 1) await inspect(page)
      await next.click()
    }
    await expect(
      page.getByRole("heading", { name: round === 1 ? "2 of 3 correct" : "3 of 3 correct" }),
    ).toBeVisible()
    assert.deepEqual(await posts(page), Array(round).fill(request))
  }
  await button(page, "Return to dashboard").click()
  await expect(page).toHaveURL(origin + "/dashboard")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hello, Aki!")
}

async function recover(page) {
  await open(page)
  await button(page, "Start quiz").click()
  await expect(page.getByRole("alert")).toContainText("Quiz generation is unavailable.")
  await expect(link(page, "Practice from the grammar library")).toHaveAttribute("href", "/study/grammar")
  await expect(page.getByRole("progressbar")).toHaveCount(0)
  assert.deepEqual(await posts(page), [request])
  await button(page, "Start quiz").click()
  await expect(page.getByRole("heading", { name: questions[0].question })).toBeVisible()
  await expect(page.getByRole("alert")).toHaveCount(0)
  assert.deepEqual(await posts(page), [request, request])
}

export const quizCases = [
  [
    "generated quiz uses the active learner’s level on a direct visit",
    { userId: "alternate", quizzes: [{ error: "Generator offline" }] },
    async (page) => {
      await visit(page, path)
      await expect(page.getByRole("combobox", { name: "JLPT level", exact: true })).toHaveValue("1")
      await button(page, "Start quiz").click()
      await expect.poll(() => posts(page)).toEqual([{ ...request, body: { level: 1, num_questions: 3 } }])
    },
  ],
  [
    "generated quiz deep link, feedback, scoring and new round",
    { plan: "basic", quizzes: [quiz, quiz] },
    play,
  ],
  ["generated quiz request failure and retry", { quizzes: [{ error: "Generator offline" }, quiz] }, recover],
  ["generated quiz missing data and retry", { quizzes: [{}, quiz] }, recover],
  ["generated quiz invalid answer key and retry", { quizzes: [invalid, quiz] }, recover],
  [
    "free learner cannot generate a quiz by deep link",
    { plan: "free" },
    async (page) => {
      await visit(page, path)
      await expect(link(page, "Compare plans")).toHaveAttribute("href", "/pricing")
      await expect(button(page, "Start quiz")).toHaveCount(0)
      assert.deepEqual(await posts(page), [])
    },
  ],
]
