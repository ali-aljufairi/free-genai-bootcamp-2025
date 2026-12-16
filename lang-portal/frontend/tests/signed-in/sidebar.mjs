import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, link, origin, tab, visit } from "./browser.mjs"

const navigation = (page) => page.getByRole("navigation", { name: "Study navigation" })
const sidebar = (page) => page.locator("[data-sidebar]")
const home = (scope) => link(scope, "Sorami 空見 home")
const phone = (page) => page.viewportSize().width < 966
const group = (page, name) => navigation(page).getByRole("group", { name, exact: true })
const practiceLinks = {
  "Vocabulary practice": "/study/words",
  "Kanji practice": "/study/kanji",
  "Grammar practice": "/study/grammar",
  "Reading practice": "/study/reading",
  "Word Builder": "/study/word-builder",
  Flashcards: "/study/flashcards",
}
const libraryLinks = {
  Vocabulary: "/vocabulary",
  Grammar: "/grammar",
  Groups: "/groups",
  Courses: "/study/courses",
  "Free lessons": "/learn",
}
const tools = {
  "Chat tutor": "chat",
  Handwriting: "drawing",
  "Study planner": "agent",
  "Speak and describe": "speech",
  Conversation: "companion-study",
}

async function show(page) {
  const expand = button(page, "Expand sidebar")
  if (await expand.count()) {
    await sidebar(page).hover()
    await expand.click()
  }
  await expect(navigation(page)).toBeVisible()
}

async function compactNavigation(page) {
  await visit(page, "/study")
  await button(page, "Pin Kanji").click()
  await page.locator("#study-card-words a").click()
  await expect(button(page, "Start practice")).toBeVisible()
  const nav = navigation(page)
  if (phone(page)) {
    await expect(button(nav, /^(Practice|Tutor & tools|Pinned|Recent)$/)).toHaveCount(0)
    await link(nav, "Study").click()
    await expectShortcuts(page, ["Kanji"], ["Vocabulary"])
    return
  }
  await show(page)
  const side = sidebar(page)
  const logo = home(side)
  const wide = await side.boundingBox()
  const sections = ["Practice", "Tutor & tools", "Library", "Pinned", "Recent"]
  const practice = button(nav, "Practice")
  await practice.click()
  await button(nav, "Pinned").click()
  await button(page, "Collapse sidebar").click()
  const expand = button(page, "Expand sidebar")
  const main = page.getByRole("main")
  const banner = page.getByRole("banner")
  const leave = () => page.mouse.move(page.viewportSize().width - 4, 4)
  await leave()
  await expect(expand).toHaveAttribute("aria-expanded", "false")
  await expect.poll(async () => (await side.boundingBox()).width).toBeLessThan(wide.width)
  const rail = await side.boundingBox()
  const workspace = await main.boundingBox()
  const header = await banner.boundingBox()
  const trigger = button(banner, "Search actions")
  const shortcut = trigger.locator("kbd")
  const searchPosition = await trigger.boundingBox()
  await expect(shortcut).toBeVisible()
  await expect(shortcut).toHaveText(/^(⌘K|Ctrl\+K)$/)

  async function checkWidth(width) {
    await expect.poll(async () => (await side.boundingBox()).width).toBe(width)
    await expect(expand).toHaveAttribute("aria-expanded", "false")
    if (width === wide.width) {
      await expect(side).toHaveAttribute("data-peek", "true")
      await expect(expand).toHaveCSS("opacity", "1")
      await expect(practice.locator("span")).toHaveCSS("opacity", "1")
    }
    assert.deepEqual(await main.boundingBox(), workspace)
    assert.deepEqual(await banner.boundingBox(), header)
    assert.deepEqual(await trigger.boundingBox(), searchPosition)
    assert.ok(searchPosition.x > wide.x + wide.width)
    await expect(shortcut).toBeInViewport({ ratio: 1 })
    assert.ok(
      await trigger.evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect()
        return [left + 3, (left + right) / 2, right - 3].every((x) =>
          [top + 3, bottom - 3].every((y) => element.contains(document.elementFromPoint(x, y))),
        )
      }),
      "the entire search button must be clear of the sidebar",
    )
  }

  async function checkRail() {
    await checkWidth(rail.width)
    await expect(side).toHaveAttribute("data-compact", "true")
    await expect(expand).toHaveCSS("opacity", "0")
    await expect(logo).toBeVisible()
    await expect(logo.locator("img")).toBeInViewport()
    await expect(logo.locator("span")).toHaveCSS("opacity", "0")
    await expect(nav.getByRole("button")).toHaveCount(sections.length)
    await expect(nav.getByRole("link")).toHaveCount(5)
    for (const label of sections) {
      const toggle = button(nav, label)
      await expect(toggle).toHaveAttribute("aria-expanded", "false")
      await expect(toggle.locator("span")).toHaveCSS("opacity", "0")
      const icons = await toggle
        .locator("svg")
        .evaluateAll(
          (elements) =>
            elements.filter((element) => element.checkVisibility({ opacityProperty: true })).length,
        )
      assert.equal(icons, 1)
      await expect(group(page, label)).toBeHidden()
    }
  }

  async function openSection(label) {
    const toggle = button(nav, label)
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-expanded", "true")
    const list = group(page, label)
    await expect(list).toBeVisible()
    const row = await toggle.boundingBox()
    const box = await list.boundingBox()
    assert.ok(box.x >= wide.x && box.x + box.width <= wide.x + wide.width + 1)
    assert.ok(box.y >= row.y + row.height - 1)
    await checkWidth(wide.width)
  }

  await checkRail()
  await page.mouse.move(rail.x + 2, rail.y + 2)
  await checkWidth(wide.width)
  await openSection("Practice")
  await openSection("Pinned")
  await expect(group(page, "Practice")).toBeVisible()
  await expect(link(group(page, "Pinned"), "Kanji")).toBeVisible()
  await leave()
  await checkRail()

  await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height - 2)
  await checkWidth(wide.width)
  await openSection("Recent")
  await expect(link(group(page, "Recent"), "Vocabulary")).toHaveAttribute("aria-current", "page")
  await leave()
  await checkRail()

  await link(page, "Skip to content").press("Tab")
  await expect(logo).toBeFocused()
  await checkWidth(wide.width)
  await practice.press("Enter")
  await page.keyboard.press("Tab")
  const words = link(group(page, "Practice"), "Vocabulary practice")
  await expect(words).toBeFocused()
  await expect(words).toHaveAttribute("aria-current", "page")
  await checkWidth(wide.width)
  await page.keyboard.press("Escape")
  await expect(practice).toBeFocused()
  await expect(group(page, "Practice")).toBeHidden()
  await checkWidth(wide.width)
  await main.focus()
  await checkRail()
  await page.reload()
  await expect(button(page, "Start practice")).toBeVisible()
  await checkRail()
  await practice.hover()
  await openSection("Tutor & tools")
  await button(group(page, "Tutor & tools"), "Chat tutor").click()
  await expect(page).toHaveURL(/\/study\/chat\/chat-[\da-f-]{36}$/)
  await leave()
  await checkRail()
}

async function dock(page) {
  const nav = navigation(page)
  const main = page.getByRole("main")
  const library = button(nav, "Library")
  await expect(sidebar(page)).toHaveCount(0)
  await expect(home(page.getByRole("banner"))).toBeVisible()
  await expect(button(page, /^(Open|Close) navigation$/)).toHaveCount(0)
  await expect(button(page.getByRole("banner"), "Search actions")).toBeVisible()
  await expect(nav).toBeInViewport({ ratio: 1 })
  await expect(library).toHaveAttribute("aria-expanded", "false")
  const controls = [library]
  for (const [label, href] of Object.entries({
    Today: "/dashboard",
    Study: "/study",
    Review: "/srs-review",
    Settings: "/settings",
  })) {
    await expect(link(nav, label)).toHaveAttribute("href", href)
    controls.push(link(nav, label))
  }
  const bar = await nav.boundingBox()
  const content = await main.boundingBox()
  assert.ok(Math.abs(bar.y + bar.height - page.viewportSize().height) <= 1)
  assert.ok(content.y + content.height <= bar.y + 1)
  const targets = []
  for (const control of [...controls, button(page, "Ask Mochi")]) {
    await expect(control).toBeInViewport({ ratio: 1 })
    const box = await control.boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44)
    for (const target of targets) {
      const x = Math.min(box.x + box.width, target.x + target.width) - Math.max(box.x, target.x)
      const y = Math.min(box.y + box.height, target.y + target.height) - Math.max(box.y, target.y)
      assert.ok(x < 1 || y < 1, "Mobile navigation targets overlap")
    }
    targets.push(box)
  }
  await main.evaluate((area) => {
    area.scrollTop = area.scrollHeight
  })
  await expect.poll(() => nav.boundingBox()).toEqual(bar)
  await inspect(page, "body")
  await library.click()
  await expect(library).toHaveAttribute("aria-expanded", "true")
  for (const [label, href] of Object.entries({ ...libraryLinks, Flashcards: practiceLinks.Flashcards })) {
    await expect(link(nav, label)).toHaveAttribute("href", href)
    await expect(link(nav, label)).toBeVisible()
  }
  await inspect(page, "body")
  await link(nav, "Vocabulary").click()
  await expect(page).toHaveURL(origin + "/vocabulary")
  await expect(library).toHaveAttribute("aria-expanded", "false")
  await expect(library).toHaveAttribute("aria-current", "true")
  await expect(link(nav, "Vocabulary")).toBeHidden()
  for (const [label, path] of [
    ["Review", "/srs-review"],
    ["Settings", "/settings"],
    ["Today", "/dashboard"],
  ]) {
    await link(nav, label).click()
    await expect(page).toHaveURL(origin + path)
    await expect(link(nav, label)).toHaveAttribute("aria-current", "page")
    await expect(nav).toBeInViewport({ ratio: 1 })
  }
}

async function groups(page) {
  await visit(page, "/dashboard")
  const nav = navigation(page)
  await show(page)
  await expect(link(nav, "Today")).toHaveAttribute("aria-current", "page")
  if (phone(page)) return dock(page)
  await expect(link(nav, "Study")).toHaveAttribute("href", "/study")
  await expect(link(nav, "Review")).toHaveAttribute("href", "/srs-review")
  await expect(link(nav, "Settings")).toHaveAttribute("href", "/settings")
  await expect(link(nav, "Learning goals")).toHaveAttribute("href", "/onboarding")
  const sections = ["Practice", "Tutor & tools", "Library"]
  await expect(nav.getByRole("button")).toHaveText(sections)
  for (const label of sections) {
    const toggle = button(nav, label)
    await expect(toggle).toHaveAttribute("aria-expanded", "false")
    await expect(group(page, label)).toBeHidden()
    await toggle.press("Enter")
    await expect(toggle).toHaveAttribute("aria-expanded", "true")
  }
  for (const [name, entries] of [
    ["Practice", practiceLinks],
    ["Library", libraryLinks],
  ]) {
    const links = group(page, name)
    await expect(links.getByRole("link")).toHaveText(Object.keys(entries))
    for (const [label, href] of Object.entries(entries)) {
      await expect(link(links, label)).toHaveAttribute("href", href)
    }
  }
  await expect(group(page, "Tutor & tools").getByRole("button")).toHaveText(Object.keys(tools))
  await button(nav, "Practice").press("Space")
  await expect(group(page, "Practice")).toBeHidden()
  await expect(group(page, "Tutor & tools")).toBeVisible()
  await expect(group(page, "Library")).toBeVisible()
  await inspect(page, "body")
  const menu = await nav.boundingBox()
  const side = sidebar(page)
  const logo = home(side)
  await expect(logo).toHaveAttribute("href", "/")
  await expect(logo.locator("img, [data-mochi]")).toBeVisible()
  await expect(home(page.getByRole("banner"))).toHaveCount(0)
  await expect(home(nav)).toHaveCount(0)
  const brand = await logo.boundingBox()
  const header = await page.getByRole("banner").boundingBox()
  assert.equal((await side.boundingBox()).y, 0)
  assert.ok(brand.y >= 0 && brand.y < header.height)
  assert.ok(menu.y >= brand.y + brand.height - 1)
  assert.ok(menu.y + menu.height <= page.viewportSize().height + 1)
  assert.ok(menu.x + menu.width <= (await page.locator("main").boundingBox()).x + 1)
  await link(nav, "Review").click()
  await expect(page).toHaveURL(origin + "/srs-review")
  await show(page)
  await expect(link(nav, "Review")).toHaveAttribute("aria-current", "page")
  await expect(group(page, "Tutor & tools")).toBeVisible()
  await button(nav, "Library").click()
  await page.keyboard.press("Control+k")
  const search = page.getByRole("combobox", { name: "Search destinations and activities" })
  await search.fill("Vocabulary")
  await page.getByRole("option", { name: "Vocabulary", exact: true }).click()
  await expect(page).toHaveURL(origin + "/vocabulary")
  await show(page)
  await expect(button(nav, "Library")).toHaveAttribute("aria-expanded", "false")
  await button(nav, "Library").click()
  await expect(link(nav, "Vocabulary")).toHaveAttribute("aria-current", "page")
  await button(nav, "Library").click()
  await expect(button(nav, "Library")).toHaveAttribute("aria-expanded", "false")
  await link(nav, "Review").click()
  await expect(page).toHaveURL(origin + "/srs-review")
  await page.goBack()
  await expect(page).toHaveURL(origin + "/vocabulary")
  await show(page)
  await expect(button(nav, "Library")).toHaveAttribute("aria-expanded", "false")
  for (const path of ["/vocabulary", "/study/words", "/study/chat/chat-123"]) {
    await visit(page, path)
    for (const label of sections) await expect(button(nav, label)).toHaveAttribute("aria-expanded", "false")
  }
}

function shortcuts(page, name) {
  const scope = phone(page) ? page.getByRole("main") : navigation(page)
  return scope.getByRole("group", { name, exact: true }).locator("[data-activity]")
}

async function expectShortcuts(page, pinned, recent) {
  for (const [label, names] of [
    ["Pinned", pinned],
    ["Recent", recent],
  ]) {
    if (!phone(page)) {
      const toggle = button(navigation(page), label)
      if (names.length) {
        await expect(toggle).toBeVisible()
        if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click()
      } else await expect(toggle).toHaveCount(0)
    }
    await expect(shortcuts(page, label)).toHaveText(names)
  }
}

async function launchTools(page) {
  await visit(page, "/study")
  await show(page)
  const nav = navigation(page)
  await button(page, "Pin Chat tutor").click()
  if (!phone(page)) {
    await expect(button(nav, "Pinned")).toHaveAttribute("aria-expanded", "false")
    await button(nav, "Pinned").click()
    await button(nav, "Tutor & tools").click()
  }
  for (const [label, activity] of Object.entries(tools)) {
    const row = page.locator("#study-card-" + activity)
    await row.getByRole("button", { name: new RegExp("^" + label) }).click()
    const prefix = activity === "companion-study" ? "companion" : activity
    const url = new RegExp(`/study/${activity}/${prefix}-[\\da-f-]{36}$`)
    await expect(page).toHaveURL(url)
    const first = page.url()
    const name = activity === "chat" ? "Pinned" : "Recent"
    const shortcut = shortcuts(page, name).filter({ hasText: label })
    if (phone(page)) {
      await expect(link(nav, "Study")).toHaveAttribute("aria-current", "page")
      await link(nav, "Study").click()
    } else {
      if (activity === "drawing") {
        await expect(button(nav, "Recent")).toHaveAttribute("aria-expanded", "false")
        await button(nav, "Recent").click()
      }
      await expect(shortcut).toHaveAttribute("aria-current", "page")
    }
    await shortcut.click()
    await expect(page).toHaveURL(url)
    await expect(page).not.toHaveURL(first)
    if (!phone(page)) {
      const second = page.url()
      const launch = button(group(page, "Tutor & tools"), label)
      await expect(launch).toHaveAttribute("aria-current", "page")
      await launch.click()
      await expect(page).toHaveURL(url)
      await expect(page).not.toHaveURL(second)
    }
    await link(nav, "Study").click()
  }
  await expectShortcuts(page, ["Chat tutor"], ["Conversation", "Speak and describe", "Study planner"])
}

async function pins(page) {
  await visit(page, "/study")
  await show(page)
  await expectShortcuts(page, [], [])
  const rows = page.locator("[data-study-type]")
  const pinControls = rows.getByRole("button", { name: /^Pin / })
  await expect(pinControls).toHaveCount(10)
  await button(page, "Pin Kanji").press("Space")
  await button(page, "Pin Reading").click()
  await button(page, "Pin Handwriting").click()
  await expectShortcuts(page, ["Kanji", "Reading", "Handwriting"], [])
  await expect(rows.getByRole("button", { name: /^Pin /, disabled: true })).toHaveCount(7)
  await expect(rows.getByRole("button", { name: /^Unpin /, disabled: false })).toHaveCount(3)
  await button(page, "Unpin Reading").press("Enter")
  await expect(button(page, "Pin Vocabulary")).toBeEnabled()
  await button(page, "Pin Vocabulary").click()
  await button(page, "Reorder").click()
  await button(page, "Move Vocabulary later").press("Enter")
  await button(page, "Done").click()
  await page.reload()
  await show(page)
  if (!phone(page)) await expect(button(navigation(page), "Pinned")).toHaveAttribute("aria-expanded", "false")
  await expectShortcuts(page, ["Kanji", "Handwriting", "Vocabulary"], [])
  await expect(rows.first()).toHaveAttribute("data-study-type", "kanji")
  await inspect(page, "body")
  await shortcuts(page, "Pinned").filter({ hasText: "Kanji" }).click()
  await expect(page).toHaveURL(origin + "/study/kanji")
}

async function recent(page) {
  await visit(page, "/study")
  await button(page, "Pin Kanji").click()
  for (const path of ["grammar", "words", "reading", "word-builder", "words", "kanji"]) {
    await visit(page, "/study/" + path)
    await link(navigation(page), "Study").click()
    await expect(page).toHaveURL(origin + "/study")
  }
  const expected = ["Vocabulary", "Word Builder", "Reading"]
  await expectShortcuts(page, ["Kanji"], expected)
  await button(page, "Unpin Kanji").click()
  await expectShortcuts(page, [], ["Kanji", "Vocabulary", "Word Builder"])
  await button(page, "Pin Kanji").click()
  await expectShortcuts(page, ["Kanji"], expected)
  await page.reload()
  await show(page)
  if (!phone(page)) {
    await expect(button(navigation(page), "Pinned")).toHaveAttribute("aria-expanded", "false")
    await expect(button(navigation(page), "Recent")).toHaveAttribute("aria-expanded", "false")
  }
  await expectShortcuts(page, ["Kanji"], expected)
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(button(page, "Pin Kanji")).toBeEnabled()
  await expectShortcuts(page, [], [])
  await button(page, "Pin Grammar").click()
  await page.locator("#study-card-reading a").click()
  await link(navigation(page), "Study").click()
  await expectShortcuts(page, ["Grammar"], ["Reading"])
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(button(page, "Unpin Kanji")).toBeEnabled()
  await expectShortcuts(page, ["Kanji"], expected)
  await inspect(page, "body")
  await shortcuts(page, "Recent").filter({ hasText: "Reading" }).click()
  await expect(page).toHaveURL(origin + "/study/reading")
  await link(navigation(page), "Study").click()
  await expectShortcuts(page, ["Kanji"], ["Reading", "Vocabulary", "Word Builder"])
}

async function draft(page) {
  await visit(page, "/settings")
  const name = page.getByLabel("Display name")
  await name.fill("Unsaved learner")
  if (phone(page)) {
    const library = button(navigation(page), "Library")
    await library.press("Enter")
    await expect(library).toHaveAttribute("aria-expanded", "true")
    await link(navigation(page), "Grammar").focus()
    await page.keyboard.press("Escape")
    await expect(library).toBeFocused()
    await expect(library).toHaveAttribute("aria-expanded", "false")
    await library.click()
    await library.click()
    await expect(library).toHaveAttribute("aria-expanded", "false")
    await expect(name).toHaveValue("Unsaved learner")
    return
  }
  const collapse = button(page, "Collapse sidebar")
  const expand = button(page, "Expand sidebar")
  const auto = page.viewportSize().width >= 1200 ? collapse : expand
  await expect(auto).toHaveCount(1)
  await show(page)
  const before = await page.locator("main").boundingBox()
  await collapse.press("Enter")
  await expect(expand).toHaveAttribute("aria-expanded", "false")
  await expect(name).toHaveValue("Unsaved learner")
  await expect
    .poll(async () => (await page.locator("main").boundingBox()).width)
    .toBeGreaterThan(before.width)
  await inspect(page, "body")
  await page.reload()
  await expect(expand).toHaveAttribute("aria-expanded", "false")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(auto).toHaveCount(1)
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(expand).toHaveAttribute("aria-expanded", "false")
  await sidebar(page).hover()
  await expand.click()
  await expect(collapse).toBeVisible()
  await page.reload()
  await expect(collapse).toBeVisible()
}

async function sounds(page) {
  await page.addInitScript(() => {
    const play = AudioBufferSourceNode.prototype.start
    window.feedbackSounds = 0
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.feedbackSounds++
      return play.apply(this, args)
    }
  })
  await visit(page, "/settings")
  const sounds = (scope) => scope.getByRole("switch", { name: "Study sounds", exact: true })
  const header = sounds(page.getByRole("banner"))
  const practice = sounds(page.getByRole("main"))
  await expect(header).toBeChecked()
  await header.press("Space")
  await expect(header).not.toBeChecked()
  await tab(page, "Practice").click()
  await expect(practice).toBeVisible()
  await expect(practice).not.toBeChecked()
  await page.reload()
  await expect(header).toHaveAttribute("aria-checked", "false")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(header).toBeChecked()
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(header).toHaveAttribute("aria-checked", "false")
  await tab(page, "Practice").click()
  await practice.click()
  await expect(header).toBeChecked()
  await expect.poll(() => page.evaluate(() => window.feedbackSounds)).toBe(1)
  await header.click()
  await visit(page, "/srs-review/grammar")
  await button(page, "Start review").click()
  await page.getByRole("heading", { name: /青いです/ }).press("2")
  await expect(page.getByText("Correct!", { exact: true })).toBeVisible()
  assert.equal(await page.evaluate(() => window.feedbackSounds), 0)
}

async function publicPages(page) {
  await visit(page, "/")
  await expect(navigation(page)).toHaveCount(0)
  await expect(button(page, "Collapse sidebar")).toHaveCount(0)
  await expect(button(page, "Expand sidebar")).toHaveCount(0)
  await expect(button(page, /^(Open|Close) navigation$/)).toHaveCount(0)
  const nav = page.getByRole("navigation", { name: "Main navigation" })
  await link(nav, phone(page) ? "Study" : "Study tools").click()
  await expect(page.locator("[data-study-type]")).toHaveCount(10)
  await expect(page.getByRole("button", { name: /^(Pin|Unpin) / })).toHaveCount(0)
  await expect(page.locator("[data-activity]")).toHaveCount(0)
}

async function prepareLibrary(page, { plan, saveData }) {
  await visit(page, "/dashboard")
  if (!phone(page)) await show(page)
  if (saveData)
    await page.evaluate(() =>
      Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }),
    )
  const queries = () =>
    page.evaluate(() =>
      window.calls
        .map((row) => row.path.split("?")[0])
        .filter((path) =>
          ["/api/langportal/grammar", "/api/langportal/words/search", "/api/langportal/groups"].includes(
            path,
          ),
        )
        .sort(),
    )
  assert.deepEqual(await queries(), [])
  const toggle = button(navigation(page), "Library")
  await toggle.click()
  await expect(link(navigation(page), "Vocabulary")).toBeVisible()
  const expected = saveData
    ? []
    : plan === "free"
      ? ["/api/langportal/groups"]
      : ["/api/langportal/grammar", "/api/langportal/groups", "/api/langportal/words/search"]
  await expect.poll(queries).toEqual(expected)
  await toggle.click()
  await toggle.click()
  await expect(link(navigation(page), "Grammar")).toBeVisible()
  assert.deepEqual(await queries(), expected)
  if (!saveData && plan !== "free") {
    await link(navigation(page), "Grammar").click()
    await expect(page.getByRole("heading", { name: "です", exact: true })).toBeVisible()
    assert.deepEqual(await queries(), expected)
    await page.evaluate(() => window.selectFixtureAccount("alternate"))
    await expect
      .poll(async () => (await queries()).filter((path) => path === "/api/langportal/grammar").length)
      .toBe(2)
  }
}

export const sidebarCases = [
  ["prepare the library once per learner on opening it", { plan: "pro" }, prepareLibrary],
  ["free library avoids paid catalog requests", { plan: "free" }, prepareLibrary],
  ["respect data saver when opening the library", { plan: "pro", saveData: true }, prepareLibrary],
  ["study navigation, active routes and layout", {}, groups],
  ["compact navigation expands on hover or keyboard focus without moving the lesson", {}, compactNavigation],
  ["study hub and shortcuts start fresh tutor and tool sessions", {}, launchTools],
  ["three keyboard-accessible pins survive activity reorder and reload", {}, pins],
  ["recent activities are ordered, unique and scoped to each learner", {}, recent],
  ["navigation focus, retained drafts and persisted width", {}, draft],
  ["study sounds sync across settings and persist per learner", {}, sounds],
  ["visitor keeps public navigation", { plan: "visitor" }, publicPages],
]
