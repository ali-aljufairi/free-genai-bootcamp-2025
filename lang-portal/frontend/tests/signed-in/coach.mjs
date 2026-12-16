import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, link, origin, tab, visit } from "./browser.mjs"
import { outfitCases } from "./mochi.mjs"

const launcher = (page) => button(page, "Ask Mochi")
const panel = (page) => page.getByRole("complementary", { name: "Ask Mochi" })
const pageName = (page) => panel(page).locator("h2 + span")
const composer = (page) => panel(page).getByRole("textbox", { name: "Message Mochi" })
const requests = (page) => page.evaluate(() => window.coachRequests)
const navigation = (page) =>
  page.viewportSize().width < 966 ? "dock" : page.viewportSize().width < 1200 ? "rail" : "sidebar"
const question = "I have ten minutes. What should I study?"
const answer =
  "Start with your 3 reviews, then try this N4 sentence.\n\n音楽を聞きながら、料理をします。\nI cook while listening to music.\n\nThe action before ながら happens at the same time. Can you spot the main action?"

async function start(page, path = "/dashboard") {
  await page.addInitScript(() => {
    const original = window.fetch
    const encoder = new TextEncoder()
    window.coachRequests = []
    window.fetch = async (input, options) => {
      const req = new Request(input, options)
      if (req.url !== location.origin + "/api/coach" || req.method !== "POST") return original(input, options)
      const call = { body: await req.json(), aborted: false }
      window.coachRequests.push(call)
      if (window.coachDenied) return Response.json({ code: "PLAN_REQUIRED" }, { status: 403 })
      const stream = new ReadableStream({
        start(controller) {
          req.signal.addEventListener(
            "abort",
            () => {
              call.aborted = true
              controller.error(req.signal.reason)
            },
            { once: true },
          )
          window.emitCoach = (events) => {
            const bytes = encoder.encode(events.map((event) => JSON.stringify(event) + "\n").join(""))
            const split = Math.max(1, bytes.findIndex((b) => b >= 128) + 1)
            controller.enqueue(bytes.slice(0, split))
            controller.enqueue(bytes.slice(split))
            if (events.some((event) => ["done", "error"].includes(event.type))) controller.close()
          }
        },
      })
      return new Response(stream, { headers: { "Content-Type": "application/x-ndjson" } })
    }
  })
  await visit(page, path)
}

async function send(page, content) {
  const calls = (await requests(page)).length
  await composer(page).fill(content)
  if (page.viewportSize().width < 640) await button(panel(page), "Send message").tap()
  else await composer(page).press("Enter")
  await expect.poll(() => requests(page)).toHaveLength(calls + 1)
  return (await requests(page)).at(-1).body
}

const emit = (page, ...events) => page.evaluate((events) => window.emitCoach(events), events)

async function checkLauncher(page) {
  const trigger = launcher(page)
  await expect(trigger).toBeInViewport({ ratio: 1 })
  await expect(launcher(page.getByRole("banner"))).toHaveCount(0)
  await trigger.click({ trial: true })
  const { width, height, y } = await trigger.boundingBox()
  const header = await page.getByRole("banner").boundingBox()
  assert.ok(width >= 44 && height >= 44)
  assert.ok(y >= header.y + header.height)
  if (navigation(page) === "dock") {
    const workspace = await page.getByRole("main").boundingBox()
    assert.ok(y >= workspace.y + workspace.height, "Mochi overlaps the mobile workspace")
  }
  const obscured = await trigger.evaluate((element) => {
    const main = document.querySelector("main")
    const area = main.getBoundingClientRect()
    const controls = main.querySelectorAll("button, a[href], input, select, textarea, [role=button]")
    return Array.from(controls)
      .filter((control) => {
        const box = control.getBoundingClientRect()
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        if (x < area.left || x >= area.right || y < area.top || y >= area.bottom) return false
        return control.checkVisibility() && element.contains(document.elementFromPoint(x, y))
      })
      .map((control) => control.getAttribute("aria-label") || control.textContent)
  })
  assert.deepEqual(obscured, [])
}

async function checkWindow(page) {
  const floatingPanel = panel(page)
  await expect(floatingPanel).toBeVisible()
  await expect(page.getByRole("main")).toBeVisible()
  const bounds = await floatingPanel.boundingBox()
  const header = await page.getByRole("banner").boundingBox()
  const viewport = page.viewportSize()
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1)
  assert.ok(bounds.y >= header.y + header.height - 1 && bounds.y + bounds.height <= viewport.height + 1)
  if (navigation(page) === "dock") {
    const dock = page.getByRole("navigation", { name: "Study navigation" })
    await expect(dock).toBeInViewport({ ratio: 1 })
    assert.ok(bounds.y + bounds.height <= (await dock.boundingBox()).y + 1)
  }
  return bounds
}

async function moveWindow(page, x, y) {
  const handle = panel(page).getByRole("heading", { name: "Ask Mochi", exact: true })
  const box = await handle.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 6 })
  await page.mouse.up()
  return checkWindow(page)
}

async function dragOverLesson(page) {
  await start(page, "/learn/hiragana")
  await button(page, "Test yourself").click()
  const main = page.getByRole("main")
  const answer = button(main, "a")
  await expect(answer).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const layout = async () => ({
    workspace: await main.boundingBox(),
    answer: await answer.boundingBox(),
    scroll: await main.evaluate((node) => node.scrollTop),
  })
  await checkLauncher(page)
  const before = await layout()
  await page.keyboard.press("Control+Shift+m")
  await expect(composer(page)).toBeFocused()
  const initial = await checkWindow(page)
  assert.deepEqual(await layout(), before)
  await composer(page).fill("Which vowel is this?")
  const { x, y, width, height } = before.workspace
  const top = await moveWindow(page, x + 1, y + 1)
  assert.ok(Math.abs(top.x - x) <= 1 && Math.abs(top.y - y) <= 1)
  const bottom = await moveWindow(page, x + width - 1, y + height - 1)
  assert.ok(Math.abs(bottom.x + bottom.width - x - width) <= 1)
  assert.ok(Math.abs(bottom.y + bottom.height - y - height) <= 1)
  assert.ok(bottom.x > top.x || bottom.y > top.y, "Dragging the title should move the window")
  const move = panel(page).getByRole("group", { name: /Move Mochi window/ })
  await move.press("ArrowLeft")
  await expect.poll(async () => (await panel(page).boundingBox()).x).toBeLessThan(bottom.x)
  await move.press("Home")
  await expect.poll(() => panel(page).boundingBox()).toEqual(initial)
  assert.deepEqual(await layout(), before)
  await expect(composer(page)).toHaveValue("Which vowel is this?")
  await composer(page).press("Escape")
  await expect(launcher(page)).toBeFocused()
  await checkLauncher(page)
  assert.deepEqual(await layout(), before)
  await answer.click()
  await expect(main.getByText("That’s right!")).toBeVisible()
  await launcher(page).click()
  await expect(composer(page)).toHaveValue("Which vowel is this?")
  assert.deepEqual(await requests(page), [])
}

async function floating(page) {
  await start(page)
  await expect(page.getByText("4/5 correct")).toHaveCount(4)
  await checkLauncher(page)
  await link(page.getByRole("main"), "All activities").click()
  await expect(link(page, "Review now")).toBeVisible()
  await checkLauncher(page)
  const main = page.getByRole("main")
  const viewport = page.viewportSize()
  if (viewport.width < viewport.height) {
    await page.setViewportSize({ width: viewport.height, height: viewport.width })
    await checkLauncher(page)
    await page.setViewportSize(viewport)
  }
  await button(main, "Reorder").click()
  await checkLauncher(page)
  await main.evaluate((area) => {
    area.scrollTop = (area.scrollHeight - area.clientHeight) / 2
  })
  await checkLauncher(page)
  await button(main, "Done").click()
  await main.evaluate((area) => {
    area.scrollTop = area.scrollHeight
  })
  await checkLauncher(page)
  await launcher(page).press("Enter")
  await expect(composer(page)).toBeFocused()
  await expect(launcher(page)).toBeHidden()
  await button(panel(page), "Close Ask Mochi").click()
  await expect(launcher(page)).toBeFocused()
  await expect(panel(page)).toBeHidden()
  await checkLauncher(page)
}

async function recommend(page) {
  await start(page, "/dashboard?private=do-not-share#calendar")
  const main = page.getByRole("main")
  const before = await main.boundingBox()
  await launcher(page).click()
  await expect(composer(page)).toBeFocused()
  await expect(launcher(page)).toBeHidden()
  await page.keyboard.press("Escape")
  await expect(panel(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()
  await page.keyboard.press("Control+k")
  await page.getByRole("combobox").fill("Ask Mochi")
  await page.getByRole("option", { name: "Ask Mochi" }).click()
  const request = await send(page, question)
  assert.deepEqual(request, {
    messages: [{ role: "user", content: question }],
    context: { page: "dashboard", navigation: navigation(page) },
  })
  await emit(page, { type: "status", text: "Checking your reviews" })
  await expect(panel(page)).toContainText("Checking your reviews")
  await emit(page, { type: "delta", text: answer.slice(0, 39) })
  await expect(panel(page)).toContainText("Start with your 3 reviews")
  const review = { href: "/srs-review", label: "Review due items" }
  await emit(
    page,
    { type: "delta", text: answer.slice(39) },
    {
      type: "done",
      links: [
        review,
        { label: "Off-site", href: "//example.invalid/study" },
        { label: "Service", href: "/api/coach" },
      ],
    },
  )
  await expect(panel(page)).toContainText(answer)
  await expect(link(panel(page), review.label)).toHaveAttribute("href", review.href)
  await expect(link(panel(page), "Off-site")).toHaveCount(0)
  await expect(link(panel(page), "Service")).toHaveCount(0)
  await inspect(page, "body")
  await checkWindow(page)
  assert.deepEqual(await main.boundingBox(), before)
  await link(panel(page), review.label).click()
  await expect(page).toHaveURL(origin + review.href)
  if (page.viewportSize().width < 1100) {
    await expect(panel(page)).toBeHidden()
    await launcher(page).click()
  }
  await expect(panel(page)).toContainText(answer)
  const next = "料理をします。"
  assert.deepEqual(await send(page, next), {
    messages: [...request.messages, { role: "assistant", content: answer }, { role: "user", content: next }],
    context: { page: "review", navigation: navigation(page) },
  })
  await emit(page, { type: "delta", text: "正解です！" }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("正解です！")
  await button(panel(page), "New chat").click()
  await expect(panel(page)).not.toContainText(answer)
}

async function expectLearningPreferences(page) {
  await expect(page).toHaveURL(origin + "/settings/learning")
  if (page.viewportSize().width < 1100) await expect(panel(page)).toBeHidden()
  await expect(tab(page, "Learning")).toHaveAttribute("aria-selected", "true")
  await expect(page.getByLabel("Daily review target")).toHaveValue("15")
}

async function shortcutContext(page) {
  await start(page, "/study")
  await button(page, "Pin Kanji").click()
  await page.locator("#study-card-words a").click()
  await expect(button(page, "Start practice")).toBeVisible()
  await launcher(page).click()
  const context = { pinned: ["kanji"], recent: ["words"], navigation: navigation(page) }
  const first = await send(page, "Where can I change my daily goal?")
  assert.deepEqual(first.context, { page: "words", ...context })
  const destination = { label: "Learning preferences", href: "/settings/learning" }
  await emit(
    page,
    { type: "delta", text: "Open Learning and change your daily review target." },
    {
      type: "done",
      links: [
        destination,
        { label: "Redirect", href: "/settings/learning?next=https://example.invalid" },
        { label: "Unknown setting", href: "/settings/other" },
        { label: "Invalid session", href: "/study/chat/../settings" },
      ],
    },
  )
  await expect(panel(page).getByRole("link")).toHaveCount(1)
  await link(panel(page), destination.label).click()
  await expectLearningPreferences(page)
  for (const [name, section, title] of [
    ["Learning", "learning", "Learning preferences"],
    ["Account", "account", "Account settings"],
    ["Practice", "practice", "Practice settings"],
    ["Billing", "billing", "Billing"],
  ]) {
    if (name !== "Learning") await tab(page, name).click()
    if (section === "account") {
      await page.getByLabel("Display name").fill("Unshared draft name")
      if (context.navigation === "sidebar") {
        await button(page, "Collapse sidebar").click()
        context.navigation = "rail"
      }
    }
    if (await launcher(page).isVisible()) await launcher(page).click()
    await expect(pageName(page)).toHaveText(title)
    const request = await send(page, "What can I do here?")
    assert.deepEqual(request.context, { page: section, ...context })
    assert.doesNotMatch(JSON.stringify(request), /Unshared draft name|Aki|mock-learner|@example\.invalid/)
    await emit(page, { type: "delta", text: "You are in " + name + "." }, { type: "done", links: [] })
    await expect(panel(page)).toContainText("You are in " + name + ".")
    await button(panel(page), "Close Ask Mochi").click()
  }
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(page.getByLabel("Daily review target")).toHaveValue("7")
  await launcher(page).click()
  assert.deepEqual(await send(page, question), {
    messages: [{ role: "user", content: question }],
    context: { page: "learning", navigation: navigation(page) },
  })
  await emit(page, { type: "delta", text: "Let's start a lesson." }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("Let's start a lesson.")
}

async function findPage(page) {
  await start(page, "/learn/jlpt-n3")
  await button(page, "Test yourself").click()
  await launcher(page).click()
  await expect(pageName(page)).toHaveText("JLPT N3 lesson")
  const include = panel(page).getByRole("checkbox", { name: "Include current exercise" })
  await include.check()
  const find = button(panel(page), "Find a page")
  await find.click()
  const search = panel(page).getByRole("searchbox", { name: "Find a Sorami page" })
  await expect(search).toBeFocused()
  await search.fill("no such destination")
  await expect(panel(page)).toContainText("No pages found")
  await search.press("Escape")
  await expect(find).toBeFocused()
  await expect(search).toBeHidden()
  await find.press("Enter")
  await search.fill("daily")
  const result = button(panel(page), "Learning preferences")
  await expect(result).toBeVisible()
  if (page.viewportSize().width < 640) await result.tap()
  else await search.press("Enter")
  await expectLearningPreferences(page)
  if (await launcher(page).isVisible()) await launcher(page).click()
  await expect(pageName(page)).toHaveText("Learning preferences")
  await expect(include).toHaveCount(0)
  assert.deepEqual(await requests(page), [])
}

async function lesson(page) {
  await start(page, "/srs-review/grammar")
  await button(page, "Start review").click()
  await expect(page.getByRole("heading", { name: /青いです/ })).toBeVisible()
  await checkLauncher(page)
  await launcher(page).click()
  const include = panel(page).getByRole("checkbox", { name: "Include current exercise" })
  await expect(include).not.toBeChecked()
  await button(panel(page), "Close Ask Mochi").press("2")
  await expect(page.locator("main progress")).toHaveAttribute("value", "0")
  const first = await send(page, "Give me one hint.")
  assert.deepEqual(first.context, { page: "reviewGrammar", navigation: navigation(page) })
  await emit(page, { type: "delta", text: "Which sentence are you studying?" }, { type: "done", links: [] })
  await include.check()
  const { context } = await send(page, "Here is my exercise.")
  assert.equal(context.page, "reviewGrammar")
  assert.match(context.topic, /空（　）青いです。/)
  assert.doesNotMatch(context.topic, /marks the subject|correct|session_id|question_id/)
  assert.ok(Array.from(context.topic).length <= 500)
  await emit(page, { type: "delta", text: "Which particle marks the subject?" }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("Which particle marks the subject?")
  await expect(include).not.toBeChecked()
  const followup = await send(page, "How do I use that particle?")
  assert.deepEqual(followup.context, { page: "reviewGrammar", navigation: navigation(page) })
  assert.doesNotMatch(JSON.stringify(followup), /青いです/)
  await emit(page, { type: "delta", text: "Try it after the subject." }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("Try it after the subject.")
  await button(panel(page), "Close Ask Mochi").click()
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0")
  await page.keyboard.press("2")
  await expect(page.getByText("Correct!", { exact: true })).toBeVisible()
  await checkLauncher(page)
}

async function longReading(page) {
  await start(page, "/srs-review/reading")
  await button(page, "Start review").click()
  await expect(page.getByRole("heading", { name: /青いです/ })).toBeVisible()
  await launcher(page).click()
  await panel(page).getByRole("checkbox", { name: "Include current exercise" }).check()
  const { context } = await send(page, "Help me understand the passage.")
  assert.equal(context.page, "reviewReading")
  assert.ok(Array.from(context.topic).length <= 500)
  assert.match(context.topic, /東京/)
  assert.doesNotMatch(context.topic, /unshared ending|�/)
  await emit(page, { type: "delta", text: "東京 means Tokyo." }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("東京 means Tokyo.")
}

async function recover(page) {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"))
  await start(page)
  await expect(page.locator("html")).toHaveClass(/dark/)
  await launcher(page).click()
  const first = await send(page, "When should I use が?")
  await emit(page, { type: "error", text: "Couldn’t finish this reply." })
  await button(panel(page), "Retry").click()
  await expect.poll(() => requests(page)).toHaveLength(2)
  assert.deepEqual((await requests(page))[1].body, first)
  await emit(page, { type: "delta", text: "空が青いです。The sky is blue." }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("空が青いです。")
  await inspect(page, "body")
  await send(page, "One more example, please.")
  await button(panel(page), "Stop response").click()
  await expect.poll(async () => (await requests(page)).at(-1).aborted).toBe(true)
  await expect(button(panel(page), "Stop response")).toBeHidden()
}

async function conversation(page) {
  await start(page)
  await launcher(page).click()
  const history = []
  await composer(page).fill("勉強".repeat(800))
  await expect(composer(page)).toHaveValue("勉強".repeat(750))
  for (const word of ["空", "雲", "晴れ", "雪", "嵐", "風", "雨"]) {
    const content = word + "の読み方は？"
    history.push({ role: "user", content })
    const { messages } = await send(page, content)
    assert.deepEqual(messages, history.slice(-11))
    const response = `<b>${word}</b>`
    history.push({ role: "assistant", content: response })
    await emit(page, { type: "delta", text: response }, { type: "done", links: [] })
    await expect(panel(page)).toContainText(response)
    await expect(button(panel(page), "Send message")).toBeVisible()
  }
  await expect(panel(page).locator("b")).toHaveCount(0)
}

async function switchUser(page) {
  await start(page)
  await launcher(page).click()
  await send(page, "My private practice prompt")
  await emit(page, { type: "delta", text: "First learner’s answer" })
  await expect(panel(page)).toContainText("First learner’s answer")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect.poll(async () => (await requests(page))[0].aborted).toBe(true)
  await expect(panel(page)).toBeHidden()
  await launcher(page).click()
  await expect(panel(page)).not.toContainText("First learner’s answer")
  await expect(composer(page)).toHaveValue("")
  assert.deepEqual((await send(page, "New learner")).messages, [{ role: "user", content: "New learner" }])
  await emit(page, { type: "delta", text: "こんにちは！" }, { type: "done", links: [] })
  await expect(panel(page)).toContainText("こんにちは！")
}

async function navigationDraft(page) {
  await start(page)
  await page.keyboard.press("Control+Shift+m")
  await expect(composer(page)).toBeFocused()
  await composer(page).fill("教えてください。")
  await composer(page).press("Shift+Enter")
  await page.keyboard.insertText("What does this mean?")
  if (page.viewportSize().width < 966) {
    const dock = page.getByRole("navigation", { name: "Study navigation" })
    await checkWindow(page)
    const study = link(dock, "Study")
    if (page.viewportSize().width < 640) await study.tap()
    else await study.click()
    await expect(page).toHaveURL(origin + "/study")
    await expect(panel(page)).toBeHidden()
    await checkLauncher(page)
    await launcher(page).click()
    await expect(dock).toBeInViewport({ ratio: 1 })
    await expect(study).toHaveAttribute("aria-current", "page")
  } else {
    await page.locator("[data-sidebar]").hover()
    await button(page, /^(Expand|Collapse) sidebar$/).click()
    await expect(panel(page)).toBeVisible()
  }
  await expect(composer(page)).toHaveValue("教えてください。\nWhat does this mean?")
  assert.deepEqual(await requests(page), [])
  await page.evaluate(() => window.selectFixtureAccount("another"))
  await launcher(page).click()
  await expect(composer(page)).toHaveValue("")
}

async function denied(page) {
  await start(page)
  await page.evaluate(() => {
    window.coachDenied = true
  })
  await launcher(page).click()
  await send(page, "What should I learn first?")
  await expect(link(panel(page), "See plans")).toHaveAttribute("href", "/pricing")
}

async function learningSummary(page) {
  await start(page, "/dashboard")
  const history = page.locator('a[href="/dashboard/learning"]').first()
  const requests = () =>
    page.evaluate(
      () => window.calls.filter((row) => row.path === "/api/langportal/dashboard/learning?furigana=1").length,
    )
  await history.focus()
  await expect.poll(requests).toBe(1)
  await history.click()
  await expect(page.getByRole("heading", { name: "Learning history" })).toBeVisible()
  await expect(page.getByText(/Totals by activity for the last 30 days/)).toBeVisible()
  for (const [title, route] of [
    ["Clips", "/study/clips"],
    ["Vocabulary", "/study/words"],
    ["Grammar", "/study/grammar"],
  ]) {
    const row = page
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: new RegExp(title) }) })
    await expect(link(row, "Practice again · " + title)).toHaveAttribute("href", route)
  }
  await expect(page.getByRole("cell", { name: "12 / 18" })).toBeVisible()
  await expect(page.getByText("約束", { exact: true })).toBeVisible()
  assert.equal(await requests(), 1)
  assert.equal(
    await page.evaluate(() => window.calls.some((row) => row.path === "/api/langportal/furigana")),
    false,
  )
  const toggle = page.getByRole("switch", { name: "Share this summary with AI tutors" })
  await expect(toggle).not.toBeChecked()
  await inspect(page)
  await toggle.click()
  await page.reload()
  await expect(toggle).toBeChecked()
  await launcher(page).click()
  const { context } = await send(page, "What should I revisit?")
  assert.equal(context.learningSummary, true)
  assert.equal(context.page, "history")
  assert.doesNotMatch(JSON.stringify(context), /約束|answers|misses/)
  await emit(page, { type: "delta", text: "Try a short review." }, { type: "done", links: [] })
  await button(panel(page), "Close Ask Mochi").click()
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(page.getByText(/No saved sessions/)).toBeVisible()
  await expect(toggle).not.toBeChecked()
  await expect(page.getByText("約束", { exact: true })).toHaveCount(0)
}

export const coachCases = [
  ["learning history, optional summary sharing and account change", { plan: "pro" }, learningSummary],
  ...outfitCases,
  ["Ask Mochi moves above an active lesson without resizing it or losing the answer", {}, dragOverLesson],
  ["Ask Mochi navigation, UTF-8 streaming and recommendations", {}, recommend],
  [
    "Ask Mochi recognizes shortcuts and follows the active Settings tab without sharing a draft",
    {},
    shortcutContext,
  ],
  ["Ask Mochi finds Learning preferences locally and drops the previous lesson", {}, findPage],
  ["Ask Mochi exercise sharing and return to practice", {}, lesson],
  ["Ask Mochi floats over the workspace without blocking controls", {}, floating],
  [
    "Ask Mochi bounds long mixed-script reading passages",
    { passage: "東京で朝ごはんを食べます。".repeat(60) + "unshared ending" },
    longReading,
  ],
  ["Ask Mochi dark mode, retry and cancellation", {}, recover],
  ["Ask Mochi bounds turn history and renders replies as text", {}, conversation],
  ["Ask Mochi conversation isolation during account switch", {}, switchUser],
  ["Ask Mochi keeps unsent drafts during navigation until account switch", {}, navigationDraft],
  ["Ask Mochi server plan denial", {}, denied],
  [
    "Ask Mochi is unavailable to visitors",
    { plan: "visitor" },
    async (page) => {
      await start(page, "/study")
      await expect(launcher(page)).toHaveCount(0)
      assert.equal(
        await page.evaluate(() => window.calls.some((call) => call.path === "/api/langportal/mochi")),
        false,
      )
      assert.deepEqual(await requests(page), [])
    },
  ],
]
