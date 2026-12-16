import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, visit } from "./browser.mjs"

const chatPath = "/study/chat/chat-fixture"
const input = (page) => page.getByRole("textbox", { name: "Message the tutor" })

async function checkWorkspace(page) {
  const main = page.getByRole("main")
  const send = button(main, "Send message")
  const mode = main.getByRole("combobox", { name: "Tutor mode" })
  await expect(input(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const area = await main.boundingBox()
  const composer = await main.locator("form").boundingBox()
  const field = await input(page).boundingBox()
  const finish = await main.getByRole("button", { name: /Save and finish|Retry save/ }).boundingBox()
  const selector = await mode.boundingBox()
  assert.ok(Math.abs(selector.y - finish.y) < 10, "Mode and finish should share a row")
  assert.ok(composer.width >= area.width - 80, `Composer uses ${composer.width} of ${area.width}px`)
  assert.ok(field.width >= composer.width - (area.width < 966 ? 105 : 225), "Message field stays full width")
  assert.ok(area.y + area.height - composer.y - composer.height <= 46, "Composer should use the full height")
  assert.ok(
    await main.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    "Only messages should scroll",
  )
  await expect(send).toBeInViewport({ ratio: 1 })
  await expect(mode).toBeInViewport({ ratio: 1 })
  await expect(main.getByRole("combobox", { name: "Response style" })).toBeInViewport({ ratio: 1 })
  await send.click({ trial: true })
}

async function tutorLayout(page) {
  await visit(page, chatPath)
  const example = button(page, "When do I use は instead of が?")
  await example.press("Enter")
  await expect(input(page)).toBeFocused()
  await expect(input(page)).toHaveValue("When do I use は instead of が?")
  await checkWorkspace(page)
  const phone = page.viewportSize().width < 640
  await page.setViewportSize(phone ? { width: 320, height: 640 } : { width: 2560, height: 1440 })
  await checkWorkspace(page)
  await expect(example).toBeInViewport({ ratio: 1 })
  await expect(button(page, "Help me practice ～たほうがいい.")).toBeInViewport({ ratio: 1 })
  if (!phone) {
    await button(page, "Collapse sidebar").click()
    await page.mouse.move(2000, 300)
    await expect(button(page, "Expand sidebar")).toHaveAttribute("aria-expanded", "false")
    await checkWorkspace(page)
  }
  await inspect(page)
}

async function tutorHistory(page) {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark")
    sessionStorage.setItem(
      "sorami:unsaved-chat:mock-learner:chat-fixture",
      JSON.stringify({
        session_id: "chat-fixture",
        model_used: "balanced",
        prompt_used: "Grammar-Explainer",
        messages: [
          { id: "one", role: "user", content: "東京へ行きます。".repeat(50) },
          { id: "two", role: "assistant", content: "東京に行きます。".repeat(500) },
        ],
      }),
    )
  })
  await visit(page, chatPath)
  await expect(page.locator("html")).toHaveClass(/dark/)
  const log = page.getByRole("log", { name: "Conversation" })
  await expect(log).toBeVisible()
  await input(page).fill("What does へ mean here?")
  await checkWorkspace(page)
  assert.ok(await log.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth))
  await log.press("Home")
  await expect.poll(() => log.evaluate((el) => el.scrollTop)).toBe(0)
  await checkWorkspace(page)
  await inspect(page)
}

export async function openTutorFormatting(page, dark) {
  const messages = [
    {
      id: "table",
      role: "assistant",
      content: [
        "### Grammar explanation",
        "",
        "| Particle | Basic form | When to use it |",
        "| --- | --- | --- |",
        "| は | Noun + は | Introduce the topic.<br>Contrast two things. |",
        "| が | Noun + が | Identify the subject.<br />Answer who or what. |",
      ].join("\n"),
    },
    {
      id: "text",
      role: "assistant",
      content:
        "Use **は** for the topic.<BR/>Use **が** for new information. The code `<br>` stays literal. <img src=x>",
    },
  ]
  await page.addInitScript(
    ({ dark, messages }) => {
      localStorage.setItem("theme", dark ? "dark" : "light")
      sessionStorage.setItem(
        "sorami:unsaved-chat:mock-learner:chat-fixture",
        JSON.stringify({
          session_id: "chat-fixture",
          model_used: "balanced",
          prompt_used: "Grammar-Explainer",
          messages,
        }),
      )
    },
    { dark, messages },
  )
  await visit(page, chatPath)
  await expect(page.getByRole("table")).toBeVisible()
}

async function tutorFormatting(page) {
  const phone = page.viewportSize().width < 640
  await page.setViewportSize(phone ? { width: 320, height: 720 } : { width: 1280, height: 850 })
  await openTutorFormatting(page, phone)
  const log = page.getByRole("log", { name: "Conversation" })
  const table = log.getByRole("table")
  await expect(table.locator("br")).toHaveCount(2)
  await expect(log.locator("p br")).toHaveCount(1)
  await expect(log.locator("code")).toHaveText("<br>")
  await expect(log.locator("img")).toHaveCount(0)
  const borders = await table.evaluate((el) => {
    const expected = getComputedStyle(el).getPropertyValue("--border").trim()
    const sample = document.createElement("div")
    sample.style.borderColor = expected
    document.body.append(sample)
    const color = getComputedStyle(sample).borderTopColor
    sample.remove()
    return [
      getComputedStyle(el).borderTopColor,
      getComputedStyle(el.querySelector("td")).borderTopColor,
      color,
    ]
  })
  assert.equal(borders[0], borders[2])
  assert.equal(borders[1], borders[2])
  const scroller = log.getByRole("region", { name: "Table" })
  if (phone) {
    assert.ok(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth))
    await scroller.focus()
    await scroller.press("ArrowRight")
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  } else {
    await expect(button(page, "Collapse sidebar")).toHaveAttribute("aria-expanded", "true")
    assert.ok((await table.getByRole("columnheader", { name: "Particle" }).boundingBox()).width >= 112)
    assert.ok((await table.getByRole("columnheader", { name: "Basic form" }).boundingBox()).width >= 144)
  }
  await inspect(page)
}

async function tutorPractice(page, theme) {
  const cue = "「私は日本語（　）上手です。」"
  const completed = "「私は日本語が上手です。」"
  await page.addInitScript(
    ({ theme, cue, completed }) => {
      localStorage.setItem("theme", theme)
      sessionStorage.setItem(
        "sorami:unsaved-chat:mock-learner:chat-fixture",
        JSON.stringify({
          session_id: "chat-fixture",
          model_used: "balanced",
          prompt_used: "Grammar-Explainer",
          messages: [
            { id: "one", role: "user", content: "When do I use は instead of が?" },
            {
              id: "two",
              role: "assistant",
              content: [
                "は introduces a topic.",
                "### Reviewed particle practice",
                cue,
                "### Self-check",
                "**が**",
                completed,
                "I'm good at Japanese.",
              ].join("\n\n"),
            },
          ],
        }),
      )
    },
    { theme, cue, completed },
  )
  await visit(page, chatPath)
  await expect(page.locator("html")).toHaveClass(theme)
  const log = page.getByRole("log", { name: "Conversation" })
  await log.press("Home")
  await expect(log).toBeFocused()
  await expect(log.getByRole("heading", { name: "Reviewed particle practice" })).toBeVisible()
  await expect(log.getByRole("heading", { name: "Self-check" })).toBeVisible()
  await expect(log.getByText(cue, { exact: true })).toBeVisible()
  await expect(log.getByText(completed, { exact: true })).toBeVisible()
  await log.press("Tab")
  await expect(input(page)).toBeFocused()
  await inspect(page)
}

export const chatCases = [
  ["Chat tutor uses the available workspace and keeps Send clear of Mochi", {}, tutorLayout],
  ["Chat tutor scrolls long messages independently in dark mode", {}, tutorHistory],
  ["Chat tutor renders safe line breaks and scrollable tables", {}, tutorFormatting],
  ...["light", "dark"].map((theme) => [
    "Chat tutor renders the reviewed exercise and supports keyboard navigation in " + theme + " mode",
    {},
    (page) => tutorPractice(page, theme),
  ]),
]
