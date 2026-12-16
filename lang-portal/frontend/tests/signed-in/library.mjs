import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, link, visit } from "./browser.mjs"

const calls = (page) => page.evaluate(() => window.calls)
const heading = (page, name) => page.getByRole("heading", { name, exact: true })

async function deleteGroup(page) {
  await page.emulateMedia({ colorScheme: "dark" })
  await visit(page, "/vocabulary?type=both")
  for (const term of ["空", "山"]) await expect(button(page, "Saved to Favorites · " + term)).toBeDisabled()
  await page.evaluate(() => history.pushState(null, "", "/groups"))
  await link(page, "Manage Favorites").click()
  await expect(button(page, "Clear favorite group · Favorites")).toHaveAttribute("aria-pressed", "true")

  const trigger = button(page, "Delete group")
  const dialog = page.getByRole("alertdialog", { name: "Delete Favorites?" })
  const confirm = button(dialog, "Delete group")
  await trigger.click()
  await expect(dialog).toContainText("Your words, kanji and study progress will be kept.")
  await expect(button(dialog, "Cancel")).toBeFocused()
  await button(dialog, "Cancel").click()
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  const deletes = async () => (await calls(page)).filter(({ method }) => method === "delete")
  assert.equal((await deletes()).length, 0)

  await trigger.click()
  await confirm.click()
  await expect(dialog.getByRole("alert")).toHaveText("Couldn’t delete this group. Try again.")
  await expect(page.locator("main h2", { hasText: "Favorites" })).toBeAttached()
  const before = (await calls(page)).length
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  await expect(heading(page, "Create your first group")).toBeVisible()
  assert.equal(new URL(page.url()).search, "")
  assert.deepEqual(
    (await deletes()).map(({ path }) => path),
    Array(2).fill("/api/langportal/groups/111"),
  )
  for (const path of ["/api/langportal/groups", "/api/langportal/users/me"]) {
    await expect
      .poll(async () =>
        (await calls(page)).slice(before).some((call) => call.method === "get" && call.path === path),
      )
      .toBe(true)
  }

  const receipt = page.getByRole("listitem").filter({ hasText: "Group deleted" })
  const checkToast = async (theme, background, foreground, border) => {
    await expect(receipt).toBeVisible()
    await expect(receipt.locator("..")).toHaveAttribute("data-sonner-theme", theme)
    await expect(receipt).toHaveCSS("background-color", background)
    await expect(receipt).toHaveCSS("color", foreground)
    await expect(receipt).toHaveCSS("border-top-color", border)
  }
  await checkToast("light", "rgb(255, 255, 255)", "rgb(16, 33, 60)", "rgb(0, 115, 77)")
  await page.emulateMedia({ colorScheme: "light" })
  await button(page, "Switch light or dark theme").click()
  await checkToast("dark", "rgb(29, 32, 35)", "rgb(246, 248, 255)", "rgb(101, 220, 173)")
  await button(receipt, "Close toast").click()
  await page.evaluate(() => history.pushState(null, "", "/vocabulary?type=both"))
  for (const term of ["空", "山"]) await expect(button(page, "Save to Favorites · " + term)).toBeEnabled()
  for (const path of ["/api/langportal/words/search?", "/api/langportal/kanji?"]) {
    assert.ok(
      (await calls(page))
        .slice(before)
        .some(
          (call) => call.method === "get" && call.path.startsWith(path) && !call.path.includes("group_id"),
        ),
    )
  }
  const after = (await calls(page)).length
  await page.evaluate(() => history.pushState(null, "", "/groups?group=111"))
  await expect(heading(page, "Group unavailable")).toBeVisible()
  assert.equal(
    (await calls(page)).slice(after).some(({ path }) => path.includes("group_id=111")),
    false,
  )
}

async function manageFreeGroup(page) {
  await visit(page, "/groups")
  await expect(heading(page, "Couldn’t load your groups")).toBeVisible()
  await button(page, "Try again").click()
  const clear = button(page, "Clear favorite group · Favorites")
  await expect(clear).toHaveAttribute("aria-pressed", "true")
  await inspect(page)
  await clear.click()
  await expect(page.getByText("Couldn’t update your favorite group. Try again.")).toBeVisible()
  await expect(clear).toHaveAttribute("aria-pressed", "true")
  await clear.click()
  await expect(button(page, "Set as favorite group · Favorites")).toHaveAttribute("aria-pressed", "false")
  assert.deepEqual(
    (await calls(page)).filter((row) => row.method === "put").map((row) => row.patch),
    [{ group_id: null }, { group_id: null }],
  )

  await link(page, "Manage Favorites").click()
  const word = button(page, "Remove 空 from Favorites")
  await word.click()
  await expect(page.getByText(/Couldn’t confirm removal/)).toBeVisible()
  await expect(word).toBeVisible()
  await word.click()
  await expect(word).toHaveCount(0)
  await button(page, "Remove 山 from Favorites").click()
  await expect(heading(page, "This group is empty")).toBeVisible()
  await link(page, "Add items").click()
  await expect(link(page, "Compare plans")).toBeVisible()
  const requests = (await calls(page)).filter(({ path }) => /words\/search|\/kanji\?/.test(path))
  assert.ok(requests.length >= 2)
  for (const { path } of requests)
    assert.equal(new URLSearchParams(path.split("?")[1]).get("group_id"), "111")
}

async function groupEditor(page) {
  async function dismissReceipt(label) {
    if (page.viewportSize().width >= 640) return
    const receipt = page.getByRole("listitem").filter({ hasText: label })
    await button(receipt, "Close toast").click()
    await expect(receipt).toHaveCount(0)
  }
  await visit(page, "/groups")
  await button(page, "New group").click()
  const dialog = page.getByRole("dialog")
  const name = dialog.getByLabel("Name", { exact: true })
  await name.fill("Favorites")
  await expect(button(page, "Create group")).toBeDisabled()
  await name.fill("空".repeat(34))
  await expect(dialog.getByRole("alert")).toHaveText("Please shorten the group name.")
  await name.fill("  Outdoors  ")
  await dialog.getByLabel("Description (optional)").fill("  Trip to Kyoto  ")
  await inspect(page, '[role="dialog"]')
  await button(page, "Create group").click()
  await expect(heading(page, "Outdoors")).toBeVisible()
  await dismissReceipt("Group created")
  await expect(heading(page, "This group is empty")).toBeVisible()
  assert.equal(new URL(page.url()).searchParams.get("group"), "112")
  await button(page, "Edit Outdoors").click()
  await expect(dialog.getByLabel("Description (optional)")).toHaveValue("Trip to Kyoto")
  await name.fill("Travel")
  await button(page, "Save changes").click()
  await expect(heading(page, "Travel")).toBeVisible()
  await dismissReceipt("Group updated")
  await button(page, "Set as favorite group · Travel").click()
  await expect(button(page, "Clear favorite group · Travel")).toHaveAttribute("aria-pressed", "true")
  await dismissReceipt("Favorite group updated")
  await link(page, "Add items").click()
  await button(page, "Save to Travel · 空").click()
  await expect(button(page, "Saved to Travel · 空")).toBeDisabled()
  await dismissReceipt("Saved to Travel")

  await button(page, "Add 山 to groups").click()
  const choice = (group) => dialog.getByRole("checkbox", { name: group })
  await expect(choice("Travel")).toBeChecked()
  await choice("Favorites").check()
  await button(page, "Add (2)").click()
  await expect(dialog.getByRole("alert")).toContainText("Only unsaved groups")
  await expect(choice("Favorites")).toBeChecked()
  await expect(choice("Favorites")).toBeDisabled()
  await expect(choice("Travel")).toBeChecked()
  await button(page, "Add (1)").click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, "Saved to Travel · 山")).toBeDisabled()
  await link(page, "Done").click()
  await expect(button(page, "Remove 空 from Travel")).toBeVisible()
  await expect(button(page, "Remove 山 from Travel")).toBeVisible()
  await inspect(page)
  await link(page, "All groups").click()
  await expect(link(page, "Travel Trip to Kyoto 1 word · 1 kanji")).toBeVisible()
  const writes = (await calls(page)).filter((row) => row.method !== "get")
  assert.deepEqual(
    writes.map((row) => row.path.replace("/api/langportal/", "")),
    [
      "groups",
      "groups/112",
      "users/me/favorite_group",
      "groups/112/words",
      "groups/112/kanji",
      "groups/111/kanji",
      "groups/112/kanji",
    ],
  )
  assert.deepEqual(writes[2].patch, { group_id: 112 })
}

async function firstFavorite(page) {
  await visit(page, "/vocabulary")
  const save = button(page, "Save to Favorites · 空")
  await save.click()
  await expect(page.getByText("Couldn’t save to favorites. Try again.")).toBeVisible()
  await expect(save).toBeEnabled()
  await save.click()
  await expect(button(page, "Saved to Favorites · 空")).toBeDisabled()
  const nav = page.getByRole("navigation", { name: "Study navigation" })
  await button(nav, "Library").click()
  await link(nav, "Groups").click()
  await expect(link(page, "Favorites 1 word · 0 kanji")).toBeVisible()
  const writes = (await calls(page)).filter((row) => row.method !== "get")
  assert.deepEqual(
    writes.map((row) => row.body ?? row.patch),
    [{ name: "Favorites" }, { group_id: 111 }, { word_id: 44 }, { word_id: 44 }],
  )
}

async function storedMemberships(page) {
  await visit(page, "/vocabulary?type=both")
  for (const term of ["空", "山"]) {
    await expect(button(page, "Saved to Favorites · " + term)).toBeDisabled()
    await button(page, "Add " + term + " to groups").click()
    const dialog = page.getByRole("dialog")
    const saved = dialog.getByRole("checkbox", { name: /Favorites/ })
    await expect(saved).toBeChecked()
    await expect(saved).toBeDisabled()
    await expect(button(dialog, "Add (0)")).toBeDisabled()
    await button(dialog, "Cancel").click()
    await page.reload()
    await expect(button(page, "Saved to Favorites · " + term)).toBeDisabled()
  }
  assert.ok((await calls(page)).every((row) => row.method === "get"))
}

async function resetVocabularyFilters(page, { theme }) {
  await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme)
  await visit(page, "/vocabulary?type=kanji&q=峠&kun=1&sort=frequency&page=2&addTo=111")
  await expect(heading(page, "峠")).toBeVisible()
  await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`))
  const filteredUrl = page.url()
  const params = () => Object.fromEntries(new URL(page.url()).searchParams)
  const search = page.getByRole("searchbox", { name: "Search Japanese or English" })
  const types = page.getByRole("group", { name: "Vocabulary type" })
  const kanji = types.getByRole("button", { name: /^kanji$/i })
  await button(page, "Filters (2)").press("Enter")
  const kunyomi = page.getByRole("checkbox", { name: "Kun’yomi", exact: true })
  const sort = page.getByLabel("Sort kanji")
  await expect(kunyomi).toBeChecked()
  await expect(sort).toHaveValue("frequency")
  await inspect(page)
  const viewport = page.viewportSize()
  if (viewport.width === 390) {
    await page.setViewportSize({ ...viewport, width: 320 })
    await inspect(page)
    await page.setViewportSize(viewport)
  }

  const clear = button(page, "Clear filters")
  await button(page, "Remove filter Kanji frequency").focus()
  await page.keyboard.press("Tab")
  await expect(clear).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(heading(page, "峠")).toBeVisible()
  await expect(kanji).toHaveAttribute("aria-pressed", "true")
  await expect(search).toHaveValue("峠")
  await expect(kunyomi).not.toBeChecked()
  await expect(sort).toHaveValue("")
  await expect(clear).toHaveCount(0)
  assert.deepEqual(params(), { type: "kanji", q: "峠", addTo: "111" })
  await expect(link(page, "Done")).toHaveAttribute("href", "/groups?group=111")

  await page.goBack()
  await expect(page).toHaveURL(filteredUrl)
  await expect(kunyomi).toBeChecked()
  await expect(sort).toHaveValue("frequency")

  await search.fill("empty")
  await expect(heading(page, "No matching entries")).toBeVisible()
  await button(page, "Browse all words").press("Enter")
  await expect(types.getByRole("button", { name: /^words$/i })).toHaveAttribute("aria-pressed", "true")
  await expect(search).toHaveValue("")
  await expect(page.getByText("Sky", { exact: true })).toBeVisible()
  assert.deepEqual(params(), {})

  await visit(page, "/vocabulary?group=111")
  const both = types.getByRole("button", { name: /^both$/i })
  await expect(both).toHaveAttribute("aria-pressed", "true")
  await clear.press("Enter")
  await expect(both).toHaveAttribute("aria-pressed", "true")
  assert.deepEqual(params(), { type: "both" })
}

async function unavailable(page) {
  await visit(page, "/groups?group=222")
  await expect(heading(page, "Group unavailable")).toBeVisible()
  await expect(link(page, "Add items")).toHaveCount(0)
  assert.ok(
    !(await calls(page)).some((row) => row.method !== "get" || /words\/search|\/kanji\?/.test(row.path)),
  )
  for (const path of ["/grammar", "/grammar/71"]) {
    await visit(page, path)
    await expect(link(page, "Compare plans")).toBeVisible()
    assert.ok(!(await calls(page)).some((row) => row.path.includes("/grammar")))
  }
}

async function search(page) {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"))
  await visit(page, "/grammar")
  await expect(heading(page, "〜ながら")).toBeVisible()
  const field = page.getByRole("searchbox", { name: "Search grammar patterns" })
  const area = page.getByRole("search")
  const hint = area.locator("kbd")
  const touch = page.viewportSize().width < 640
  if (touch) {
    await expect(hint).toBeHidden()
    const n5 = await button(page, "N5").boundingBox()
    assert.ok(n5.width >= 44 && n5.height >= 44)
    await area.tap({ position: { x: 20, y: 20 } })
  } else {
    await expect(hint).toBeVisible()
    const idle = await field.evaluate((el) => getComputedStyle(el).borderColor)
    await area.hover()
    await expect(field).not.toHaveCSS("border-color", idle)
    const box = await area.boundingBox()
    await area.click({ position: { x: box.width - 20, y: 20 } })
    await expect(field).toBeFocused()
    await field.blur()
    await area.click({ position: { x: 20, y: 20 } })
  }
  await expect(field).toBeFocused()
  await expect(field).toHaveCSS("outline-style", "solid")
  await expect(hint).toBeHidden()
  await field.dispatchEvent("compositionstart")
  await field.fill("ながら")
  await field.press("Enter")
  assert.equal(new URL(page.url()).searchParams.get("q"), null)
  await field.dispatchEvent("compositionend")
  await expect(heading(page, "です")).toHaveCount(0)
  assert.equal(new URL(page.url()).searchParams.get("q"), "ながら")
  await field.blur()
  await page.keyboard.press("/")
  await expect(field).toBeFocused()
  await page.keyboard.type("missing")
  await expect(field).toHaveValue("missing")
  await expect(heading(page, "No matching grammar points")).toBeVisible()
  await expect(link(page, "Check my JLPT level")).toHaveCount(0)
  await inspect(page)
  await button(page, "Clear search").click()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue("")
  await expect(heading(page, "です")).toBeVisible()
  assert.equal(new URL(page.url()).searchParams.has("q"), false)
}

async function grammar(page) {
  await visit(page, "/grammar")
  await expect(heading(page, "Couldn’t load grammar points")).toBeVisible()
  await button(page, "Try again").click()
  await expect(heading(page, "〜ながら")).toBeVisible()
  assert.ok(!(await calls(page)).some((row) => /^\/api\/langportal\/grammar\/\d+/.test(row.path)))
  await expect(page.getByRole("link", { name: /Available levels/ })).toHaveAttribute(
    "href",
    "/settings/learning",
  )
  await inspect(page)
  await button(page, "N5").click()
  await page.getByLabel("Learning status").selectOption("new")
  await expect(heading(page, "〜ながら")).toHaveCount(0)
  const list = page.url()
  const detailRequests = async () =>
    (await calls(page)).filter((row) => row.path.startsWith("/api/langportal/grammar/71"))
  await page.locator("#point-71").focus()
  await expect
    .poll(detailRequests)
    .toEqual([{ method: "get", path: "/api/langportal/grammar/71?furigana=1" }])
  await heading(page, "です").click()
  await expect(page.getByText("It is a mountain.")).toBeVisible()
  assert.equal((await detailRequests()).length, 1)
  await expect(page.locator("main ruby rt").first()).toHaveText("やま")
  assert.ok(!(await calls(page)).some((row) => row.path === "/api/langportal/furigana"))
  await inspect(page)
  await button(page, "Hide readings").click()
  await expect(page.getByText("山です。", { exact: true })).toBeVisible()
  await button(page, "Hide English").click()
  await expect(page.getByText("It is a mountain.")).toHaveCount(0)
  const learn = button(page, "Mark as learned")
  await expect(page.getByText("Find it later with the Learned filter.")).toBeVisible()
  await learn.click()
  await expect(page.getByText("Couldn’t confirm your progress. Try again.")).toBeVisible()
  const saved = link(page, "View learned grammar")
  await expect(saved).toHaveCount(0)
  await learn.click()
  await expect(page.getByText("Saved as learned")).toBeVisible()
  await expect(saved).toHaveAttribute("href", "/grammar?status=learned")
  await expect(learn).toHaveCount(0)
  await link(page, "Back to grammar").click()
  await expect(page).toHaveURL(list)
  await expect(heading(page, "No matching grammar points")).toBeVisible()
  await page.getByLabel("Learning status").selectOption("learned")
  await expect(heading(page, "です")).toBeVisible()
  await expect(heading(page, "〜ながら")).toHaveCount(0)
  await heading(page, "です").click()
  await expect(learn).toHaveCount(0)
  await saved.click()
  await expect(page.getByLabel("Learning status")).toHaveValue("learned")
  await expect(heading(page, "です")).toBeVisible()
  await expect(heading(page, "〜ながら")).toBeVisible()
  const saves = (await calls(page)).filter(
    (row) => row.method === "post" && row.path !== "/api/langportal/furigana",
  )
  assert.deepEqual(
    saves.map((row) => row.path),
    Array(2).fill("/api/langportal/grammar/71/learned"),
  )
}

async function missingGrammar(page) {
  await visit(page, "/grammar/invalid")
  await expect(heading(page, "Grammar point not found")).toBeVisible()
  assert.ok(!(await calls(page)).some((row) => row.path.includes("/grammar")))
  await visit(page, "/grammar/404")
  await expect(heading(page, "Grammar point not found")).toBeVisible()
  await visit(page, "/grammar/73")
  await expect(page.getByText("Couldn’t check your progress.")).toBeVisible()
  await expect(button(page, "Mark as learned")).toHaveCount(0)
  await expect(link(page, "View learned grammar")).toHaveCount(0)
  assert.ok((await calls(page)).every((row) => row.method === "get"))
}

export const grammarSamples = [
  {
    id: 126,
    key: "あげる",
    level: "N5",
    structure:
      "Giver(*)は(1) + Recipientに + ObjectをあげるRecipientに + Giver(*)は(1) + ObjectをあげるGiver(*)は(1) + Objectを + Recipientにあげる (*) The giver is a noun. (1) が",
    details: { meaning: "To give something to someone." },
    is_learned: false,
  },
  {
    id: 125,
    key: "(Adjective) + のは",
    level: "N5",
    structure: "［な］Adjective + な + の + は(1)［い］Adjective + の + は(1)(1) が、も",
    is_learned: false,
  },
  {
    id: 181,
    key: "そうに",
    level: "N5",
    structure: "Verb［ます］+ そうに + Verb(1) Verb［ます］(2) + そうな + Noun(1) Sounding (2) Looking",
    is_learned: false,
  },
  {
    id: 91,
    key: "Verb + まで",
    level: "N5",
    details: {
      caution: [
        "Consider this example in English.授業が始まるまで待った。I waited until class started.Here, 始まる is in the present tense.",
      ],
    },
    is_learned: false,
  },
]

async function grammarFormatting(page) {
  await visit(page, "/grammar")
  for (const [id, expected] of [
    [
      126,
      [
        "Giver(*)は(1) + Recipientに + Objectをあげる",
        "Recipientに + Giver(*)は(1) + Objectをあげる",
        "Giver(*)は(1) + Objectを + Recipientにあげる",
        "(*) The giver is a noun.",
        "(1) が",
      ],
    ],
    [125, ["［な］Adjective + な + の + は(1)", "［い］Adjective + の + は(1)", "(1) が、も"]],
    [
      181,
      ["Verb［ます］+ そうに + Verb(1)", "Verb［ます］(2) + そうな + Noun", "(1) Sounding", "(2) Looking"],
    ],
  ]) {
    const row = page.locator("#point-" + id)
    await expect(row.locator("li")).toHaveText(expected)
    await row.click()
    const structure = heading(page, "Structure").locator("..")
    await expect(structure.locator("li")).toHaveText(expected)
    await link(page, "Back to grammar").click()
  }
  await visit(page, "/grammar/91")
  await expect(heading(page, "Usage notes").locator("..").locator("p")).toHaveText([
    "Consider this example in English.",
    "授業が始まるまで待った。",
    "I waited until class started.",
    "Here, 始まる is in the present tense.",
  ])
  await inspect(page)
}

const deadlineSample = {
  id: 96,
  key: "Noun + まで",
  level: "N5",
  is_learned: false,
  examples: [
    { id: 1, japanese: "どこまで行く？", english: "How far will you go?" },
    { id: 2, japanese: "朝まで待ちました。", english: "I waited until morning." },
  ],
  relations: [
    {
      id: 3,
      pattern: "までに",
      description: "まで marks an endpoint (until). までに marks a deadline (by).",
    },
    { id: 4, pattern: "Verb + まで", description: "Until something happens." },
  ],
}

async function grammarRelations(page, { theme }) {
  await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme)
  await visit(page, "/grammar/96")
  await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`))

  const examples = heading(page, "Examples").locator("../..")
  const related = heading(page, "Related grammar").locator("..")
  await expect(examples.locator("ol > li > span")).toHaveText(["01", "02"])
  await expect(examples.getByRole("button", { name: "Play audio" })).toHaveCount(2)
  await expect(examples.getByText("How far will you go?", { exact: true })).toBeVisible()
  await expect(related.locator("ul > li > p[lang=ja]")).toHaveText(["までに", "Verb + まで"])
  await expect(related.getByText(/まで marks an endpoint.*までに marks a deadline/)).toBeVisible()
  await expect(related.locator("ol")).toHaveCount(0)
  await expect(related.getByRole("button")).toHaveCount(0)
  await expect(page.getByText("[SYNONYM]", { exact: false })).toHaveCount(0)

  const english = button(examples, "Hide English")
  await english.focus()
  await page.keyboard.press("Tab")
  const firstAudio = button(examples, "Play audio").first()
  await expect(firstAudio).toBeFocused()
  await expect(firstAudio).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Shift+Tab")
  await expect(english).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(examples.getByText("How far will you go?", { exact: true })).toHaveCount(0)
  await inspect(page)
  if (page.viewportSize().width < 640) {
    await page.setViewportSize({ width: 320, height: 720 })
    await expect(related.getByRole("listitem")).toHaveCount(2)
    await inspect(page)
  }
}

async function sentencePractice(page) {
  // Synthetic audio only. No microphone permission or provider access.
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance) => {
      window.spoken = utterance.text
      utterance.onend()
    }
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.denyMic) throw new Error("Denied")
      const ctx = new AudioContext()
      const destination = ctx.createMediaStreamDestination()
      const source = ctx.createOscillator()
      source.connect(destination)
      source.start()
      window.track = destination.stream.getAudioTracks()[0]
      return destination.stream
    }
  })
  await visit(page, "/grammar/96")
  const mode = page.getByRole("combobox", { name: "Sentence practice" })
  await mode.selectOption("shadowing")
  await expect(page.getByText("Sentence 1 of 2")).toBeVisible()
  await button(page, "Play audio").press("Enter")
  await expect.poll(() => page.evaluate(() => window.spoken)).toBe("どこまで行く？")
  await button(page, "Hide sentence").click()
  await expect(page.getByText("How far will you go?")).toHaveCount(0)
  await button(page, "Record my voice").click()
  await expect(button(page, "Stop recording")).toBeVisible()
  await inspect(page)
  await button(page, "Stop recording").click()
  await expect(page.getByLabel("Play your recording")).toBeVisible()
  assert.equal(await page.evaluate(() => window.track.readyState), "ended")
  await button(page, "Record again").click()
  await expect(button(page, "Stop recording")).toBeVisible()
  await button(page, "Next sentence").click()
  await expect(page.getByText("I waited until morning.")).toBeVisible()
  await expect(page.getByLabel("Play your recording")).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.track.readyState)).toBe("ended")
  await page.evaluate(() => (window.denyMic = true))
  await button(page, "Record my voice").click()
  await expect(page.getByRole("alert")).toContainText("microphone permissions")
  await mode.selectOption("dictation")
  await expect(page.getByText("どこまで行く？")).toHaveCount(0)
  const field = page.getByRole("textbox", { name: "What did you hear?" })
  await field.fill("いつまで行く")
  await button(page, "Check spelling").press("Enter")
  await expect(page.getByText(/The spelling differs/)).toBeVisible()
  await field.fill("どこまで 行く")
  await button(page, "Check spelling").click()
  await expect(page.getByText("Your spelling matches.")).toBeVisible()
  await expect(page.getByText("How far will you go?")).toBeVisible()
  await inspect(page)
  await button(page, "Next sentence").click()
  await expect(field).toHaveValue("")
  await expect(page.getByText("I waited until morning.")).toHaveCount(0)
  assert.ok(!(await calls(page)).some((row) => row.method === "post" && !row.path.endsWith("/furigana")))
}

async function passageHighlights(page) {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"))
  await visit(page, "/srs-review/reading")
  const start = button(page, "Start review")
  await start.click()
  const panel = page.getByRole("region", { name: "Passage" })
  await expect(panel.locator("rt")).toHaveText("い")
  const highlight = button(page, "Highlight")
  await panel.locator("p").evaluate((passage) => {
    const selection = window.getSelection()
    selection.selectAllChildren(passage)
  })
  await highlight.click()
  const marks = panel.locator("mark")
  await expect(marks).toHaveText(["学校へ", "行", "く。"])
  await expect(panel.locator("rt")).toHaveText("い")
  await inspect(page)
  await page.reload()
  await start.click()
  await expect(marks).toHaveText(["学校へ", "行", "く。"])
  await button(page, "Undo highlight").click()
  await expect(marks).toHaveCount(0)
  await highlight.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Select text to highlight" })
  await expect(dialog.getByRole("textbox")).toBeFocused()
  await page.keyboard.press("Shift+ArrowRight")
  await page.keyboard.press("Shift+ArrowRight")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Enter")
  await expect(marks).toHaveText("学校")
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await start.click()
  await expect(panel).toBeVisible()
  await expect(marks).toHaveCount(0)
}

export const libraryCases = [
  ["sentence shadowing and dictation", { grammarSamples: [deadlineSample] }, sentencePractice],
  ["passage highlights follow the active learner", { passage: "学校へ行く。" }, passageHighlights],
  [
    "delete confirmation, recovery, cache refresh and app-themed toasts",
    { failOnce: ["delete groups/111"] },
    deleteGroup,
  ],
  ["grammar patterns, footnotes and usage paragraphs", { grammarSamples }, grammarFormatting],
  ...["light", "dark"].map((theme) => [
    `grammar examples and relations in ${theme} theme`,
    { grammarSamples: [deadlineSample], theme },
    grammarRelations,
  ]),
  [
    "free group management, favorite rollback and removal retry",
    {
      plan: "free",
      failOnce: ["get groups", "put users/me/favorite_group", "delete groups/111/words/44"],
    },
    manageFreeGroup,
  ],
  [
    "create, edit, favorite and retry only unsaved groups",
    { emptyFavoriteKanji: true, failOnce: ["post groups/112/kanji"] },
    groupEditor,
  ],
  ["word and kanji group membership after reload", {}, storedMemberships],
  ...["light", "dark"].map((theme) => [
    "vocabulary filter reset and history in " + theme + " mode",
    { theme },
    resetVocabularyFilters,
  ]),
  [
    "automatic Favorites group and failed first save",
    {
      plan: "basic",
      noGroups: true,
      failOnce: ["post groups/111/words"],
    },
    firstFavorite,
  ],
  ["unknown group and free grammar guards", { plan: "free" }, unavailable],
  ["library search, Japanese composition, shortcuts and empty results", {}, search],
  [
    "grammar list, filters, examples, learned retry and return",
    {
      plan: "basic",
      failOnce: ["get grammar", "post grammar/71/learned"],
    },
    grammar,
  ],
  ["invalid grammar point and unavailable progress", { missingStatus: true }, missingGrammar],
]
