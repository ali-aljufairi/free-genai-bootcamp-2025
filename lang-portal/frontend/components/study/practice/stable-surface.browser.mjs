import assert from "node:assert/strict"
import { join } from "node:path"
import { expect } from "@playwright/test"
import { intercept } from "../../../tests/signed-in/bundle.mjs"

const words = [
  { kanji: "上", kana: "かみ", part_of_speech: "noun", english: "above" },
  { kanji: "紙", kana: "かみ", part_of_speech: "noun", english: "paper" },
  { kanji: "山", kana: "やま", part_of_speech: "noun", english: "mountain" },
  { kanji: "海", kana: "うみ", part_of_speech: "noun", english: "sea" },
]
const kanji = [
  { character: "木", onyomi: "モク、ボク", kunyomi: "き、こ", meanings: "tree" },
  { character: "川", meanings: "river" },
  { character: "空", meanings: "sky" },
  { character: "地", meanings: "earth" },
]
const wordCard = {
  id: 821,
  question: { kana: "かみ" },
  answer: { english: words[0].english },
  options: words.map(({ english }) => ({ english })),
  correct_index: 0,
  reveal: { correct: words[0], choices: words },
}
const kanjiCard = {
  id: 901,
  question: { character: "木" },
  answer: { meanings: kanji[0].meanings },
  options: kanji.map(({ meanings }) => ({ meanings })),
  correct_index: 0,
  reveal: { correct: kanji[0], choices: kanji },
}
const stem = "空（　）青いです。"
const passage = [
  "私たちの町には、小さな図書館があります。［1］近くには公園もあります。",
  ...Array(5).fill("図書館では、毎週、地域の人が集まります。新しい本を読んだり、友だちと話したりします。"),
  "来週もこの図書館に来るつもりです。［4］、新しい本を借りようと思います。",
  "図書館が閉まる前に、もう一度行きたいです。",
].join("<br><br>")
const quiz = {
  id: 724,
  question_type: "grammar_choice",
  question_text: stem,
  answers: ["が", "を", "に", "へ"],
  correct_index: 0,
  feedback: {
    translation: "The sky is blue.",
    glosses: ["subject marker", "direct object marker", "destination or time marker", "direction marker"],
    explanation:
      "が marks the subject. 空 is what the sentence describes, and 青い tells us that the sky is blue.",
    structure: "Noun + が + adjective",
  },
}
const numbered = {
  ...quiz,
  passage,
  question_type: "passage_grammar",
  question_text: "[4]",
  answers: ["それで", "それでも", "ところが", "たとえば"],
  feedback: undefined,
  explanation: "それで links this decision to the previous sentence.",
}
const scenarios = [
  {
    name: "vocabulary",
    path: "vocabulary",
    cards: [wordCard, { ...wordCard, id: 822, question: { kana: "はな" } }],
  },
  {
    name: "kanji",
    path: "kanji",
    cards: [kanjiCard, { ...kanjiCard, id: 902, question: { character: "林" } }],
  },
  {
    name: "grammar",
    path: "grammar",
    questions: [
      quiz,
      {
        ...quiz,
        id: 725,
        question_text: "山（　）高いです。",
        feedback: {
          ...quiz.feedback,
          translation: "The mountain is tall.",
          explanation: "が marks 山 as the subject.",
        },
      },
    ],
  },
  {
    name: "passage",
    path: "grammar",
    questions: [numbered, { ...numbered, id: 725, question_text: "［１］" }],
  },
  {
    name: "reading",
    path: "reading",
    questions: [
      { ...quiz, question_type: "short_passage", passage: "<p>今日は晴れです。<br>空が青いです。</p>" },
      {
        ...quiz,
        id: 725,
        question_type: "short_passage",
        passage: "<p>明日は雨です。</p>",
        question_text: "雨（　）降ります。",
        feedback: {
          ...quiz.feedback,
          translation: "It rains.",
          explanation: "が marks 雨 as the subject of 降ります.",
          structure: "Noun + が + verb",
        },
      },
    ],
  },
]

async function layout(prompt, choices, action, progress) {
  return [
    await prompt.boundingBox(),
    ...(await Promise.all((await choices.all()).map((choice) => choice.boundingBox()))),
    await action.boundingBox(),
    await progress.boundingBox(),
  ]
}

function assertStable(before, after) {
  before.forEach((box, index) => {
    assert.ok(box && after[index])
    for (const key of ["x", "y", "width", "height"]) {
      assert.ok(
        Math.abs(box[key] - after[index][key]) <= 1,
        `Element ${index} moved: ${key} ${box[key]} → ${after[index][key]}`,
      )
    }
  })
}

// These Chromium scenarios simulate Clerk authentication, billing, routing and the API.
export async function stablePracticeChecks(t, browser, assets) {
  for (const [width, height] of [
    [390, 664],
    [1280, 720],
  ]) {
    for (const theme of ["light", "dark"]) {
      for (const scenario of scenarios) {
        await t.test(
          `stable practice with simulated authentication · ${scenario.name} · ${width}×${height} ${theme}`,
          async () => {
            const page = await browser.newPage({
              viewport: { width, height },
              colorScheme: theme,
              reducedMotion: "reduce",
            })
            try {
              await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme)
              const issues = []
              page.on("pageerror", (error) => issues.push(error.message))
              await intercept(
                page,
                assets,
                { plan: "pro", practiceCards: scenario.cards, practiceQuestions: scenario.questions },
                issues,
              )
              await page.goto("https://sorami.invalid/srs-review/" + scenario.path)
              await expect(page.locator("html")).toHaveClass(theme)
              if (scenario.name === "vocabulary") {
                const pace = page.getByLabel("Time target per question")
                await page.locator("details").filter({ has: pace }).locator("summary").click()
                await pace.selectOption("60")
              }
              await page.getByRole("button", { name: "Start review", exact: true }).click()
              await page.evaluate(() => document.fonts.ready.then(() => true))
              const choiceList = page.getByRole("list", { name: "Answer choices" })
              const choices = choiceList.getByRole("button")
              const baseline = process.env.PRACTICE_EVIDENCE_PHASE === "before"
              const screenshots = process.env.PRACTICE_EVIDENCE_DIR
              if (baseline && screenshots) {
                const oldChoices = page.locator("main ol button")
                await oldChoices.nth(1).click()
                await expect(page.getByRole("button", { name: /Next (card|question)/ })).toBeVisible()
                await page.screenshot({
                  path: join(screenshots, `before-${scenario.name}-${width}-${theme}.png`),
                })
                return
              }

              const prompt = page.locator("main").getByRole("heading", { level: 2 }).first()
              const progress = page.getByRole("progressbar", { name: "Questions answered" })
              const scroll = () =>
                page.evaluate(() => [window.scrollY, document.querySelector("main").scrollTop])
              const passagePanel = page.getByRole("region", { name: "Passage" })
              if (scenario.name === "passage") {
                const blank = passagePanel.locator("mark[data-blank]")
                await expect(blank).toHaveText("Target blank [4]")
                if (width < 1024) {
                  const panels = await Promise.all([
                    prompt.boundingBox(),
                    passagePanel.boundingBox(),
                    choices.first().boundingBox(),
                  ])
                  assert.ok(panels[0].y <= panels[1].y && panels[1].y < panels[2].y)
                  await expect(blank).toBeInViewport()
                } else {
                  const passageBounds = await passagePanel.boundingBox()
                  const choiceBounds = await choices.first().boundingBox()
                  assert.ok(passageBounds.x + passageBounds.width < choiceBounds.x)
                }
                const choiceBounds = await choices.first().boundingBox()
                await page.getByRole("link", { name: "Show in passage" }).click()
                await expect(blank).toBeFocused()
                await expect(blank).toBeInViewport()
                assert.deepEqual(await choices.first().boundingBox(), choiceBounds)
                await passagePanel.locator("p").evaluate((passage) => {
                  const afterBlank = passage.querySelector("mark").nextSibling
                  window.getSelection().setBaseAndExtent(afterBlank, 1, afterBlank, 5)
                })
                await page.getByRole("button", { name: "Highlight", exact: true }).click()
                await expect(passagePanel.locator("mark:not([data-blank])")).toHaveText("新しい本")
              }

              for (const pick of [1, 0]) {
                if (scenario.name === "passage" && pick === 0) {
                  await expect(passagePanel.locator("mark:not([data-blank])")).toHaveText("新しい本")
                  await expect(passagePanel.locator("mark[data-blank]")).toHaveText("Target blank [1]")
                }
                const actionBefore = page.getByRole("button", { name: "Choose an answer", exact: true })
                const actionAfter = page.getByRole("button", { name: /Next (card|question)|Save and finish/ })
                const picked = choices.nth(pick)
                const reveal = page.getByRole("region", { name: "Card details" })
                await expect(actionBefore).toBeDisabled()
                if (width < 1024) await expect(actionBefore).toBeInViewport({ ratio: 1 })
                await expect(reveal).toHaveCount(0)
                if (scenario.name === "vocabulary") {
                  await expect(page.getByText(/^(?:60|5\d)s$/)).toBeVisible()
                }
                await picked.focus()
                if (pick === 0) {
                  await picked.evaluate((element) => element.scrollIntoView({ block: "center" }))
                }
                const before = await layout(prompt, choices, actionBefore, progress)
                const scrollBefore = await scroll()
                if (pick === 1) await page.keyboard.press("2")
                else await picked.click()
                await expect(actionAfter).toBeEnabled()
                await expect(picked).toBeFocused()
                await expect(picked).toHaveAttribute("aria-disabled", "true")
                assertStable(before, await layout(prompt, choices, actionAfter, progress))
                assert.deepEqual(await scroll(), scrollBefore)
                if (scenario.name === "vocabulary" && pick === 1) {
                  await expect(reveal).toContainText("上 · かみ — noun · above")
                  await expect(reveal).toContainText("You picked 紙 · かみ — paper")
                  await expect(
                    page.getByRole("status").filter({ hasText: "The answer is above." }),
                  ).toContainText("You picked 紙")
                }
                if (scenario.name === "kanji")
                  await expect(reveal).toContainText("On’yomi reading モク、ボク · Kun’yomi reading き、こ")
                if (scenario.questions) {
                  const feedback = page.getByRole("region", { name: "Answer feedback" })
                  const question = scenario.questions[pick === 1 ? 0 : 1]
                  const status = feedback.getByRole("status")
                  await expect(status).toHaveCount(1)
                  await expect(status).toHaveAttribute("aria-atomic", "true")
                  await expect(status).toContainText(pick === 0 ? "Correct!" : "The answer is")
                  await expect(status).toContainText(question.feedback?.explanation ?? question.explanation)
                  const actionBounds = await actionAfter.boundingBox()
                  assert.ok((await feedback.boundingBox()).y >= actionBounds.y + actionBounds.height)
                  assert.equal(
                    await feedback.evaluate((element) => element.scrollHeight <= element.clientHeight),
                    true,
                  )
                  if (question.feedback && pick === 0) {
                    const report = feedback.getByRole("link", { name: "Report this question" })
                    const main = page.getByRole("main")
                    const beforeScroll = await main.evaluate((element) => element.scrollTop)
                    await main.evaluate((element) =>
                      element.scrollTo({ top: element.scrollHeight, behavior: "instant" }),
                    )
                    await expect
                      .poll(() => main.evaluate((element) => element.scrollTop))
                      .toBeGreaterThan(beforeScroll)
                    await expect(report).toBeInViewport({ ratio: 1 })
                    assert.equal(
                      await report.evaluate((element) => {
                        const box = element.getBoundingClientRect()
                        return element.contains(
                          document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
                        )
                      }),
                      true,
                    )
                  }
                }
                if (screenshots && pick === 1) {
                  await page.screenshot({
                    path: join(screenshots, `after-${scenario.name}-${width}-${theme}.png`),
                  })
                }
                if (pick === 1) await page.keyboard.press("ArrowRight")
              }
              assert.deepEqual(issues, [])
            } finally {
              await page.close()
            }
          },
        )
      }
    }
  }
}
