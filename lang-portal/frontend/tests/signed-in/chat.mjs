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

export const chatCases = [
  ["Chat tutor uses the available workspace and keeps Send clear of Mochi", {}, tutorLayout],
  ["Chat tutor scrolls long messages independently in dark mode", {}, tutorHistory],
]
