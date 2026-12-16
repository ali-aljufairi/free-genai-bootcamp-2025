import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, link, visit } from "./browser.mjs"

async function privateClips(page) {
  await visit(page, "/study")
  const clipReads = () =>
    page.evaluate(() => window.calls.filter((c) => c.path.includes("/clips/")).map((c) => c.path))
  await expect.poll(clipReads).toEqual(["/api/langportal/clips/library"])
  await link(page, "Clips").click()
  await expect(button(page, "Start clips")).toBeEnabled()
  assert.equal((await clipReads()).filter((path) => path.endsWith("/library")).length, 1)
  await expect(page.getByRole("heading", { name: "Your media servers" })).toBeVisible()
  await expect(page.getByText(/Private servers work/)).toBeVisible()
  await inspect(page)

  const starts = () => page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/clips/start")).length)
  const requests = () => page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/playback")).length)
  const video = page.locator("main video")
  await button(page, "Start clips").click()
  await expect(video).toBeVisible()
  await expect(page.getByText(/Auto-transcribed/)).toBeVisible()
  await video.dispatchEvent("error")
  await expect(page.getByRole("alert")).toContainText("Tailscale")
  await button(page, "Retry clip").click()
  await expect(video).toBeVisible()
  assert.equal(await requests(), 2)
  assert.equal(await starts(), 1)
  await page.keyboard.press("1")
  await expect(button(page, "Save and finish")).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: "1 of 1 correct" })).toBeVisible()
  await expect(page.getByText(/Mochi points/)).toHaveCount(0)
  await expect(video).toHaveCount(0)
  assert.equal(await requests(), 2)
  await page.getByText("Replay clip").click()
  await expect(video).toBeVisible()
  assert.equal(await requests(), 3)
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(page.getByRole("heading", { name: "No clips synced yet" })).toBeVisible()
  await expect(video).toHaveCount(0)
  await expect(page.getByText("First steps", { exact: false })).toHaveCount(0)
  await button(page, "Enter times manually").click()
  await button(page, "Preview").click()
  await expect(page.getByRole("alert")).toContainText("YouTube")
}

async function transcription(page) {
  await visit(page, "/study/clips")
  const permission = page.getByRole("group", { name: "Cloud transcription for Study room" })
  await expect(permission).toContainText("Cloud transcription off")
  await button(page, "Review and enable").press("Enter")
  await expect(permission).toContainText("Groq")
  await inspect(page)
  await button(page, "Cancel").click()
  const changes = () =>
    page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/transcription")).map((c) => c.method))
  assert.deepEqual(await changes(), [])
  await button(page, "Review and enable").click()
  await button(page, "Allow cloud transcription").click()
  await expect(permission).toContainText("Cloud transcription on")
  await button(page, "Turn off").click()
  await expect(permission).toContainText("Cloud transcription off")
  assert.deepEqual(await changes(), ["put", "delete"])
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(permission).toHaveCount(0)
}

async function wordQuestions(page) {
  await visit(page, "/study/clips")
  const picker = page.getByRole("combobox", { name: "Question", exact: true })
  await picker.selectOption("word_reading")
  await expect(page.getByText(/written in kanji/)).toBeVisible()
  await picker.selectOption("familiar")
  await expect(page.getByText(/answered correctly in vocabulary/)).toBeVisible()
  await button(page, "Start clips").click()
  await expect(page.getByRole("alert")).toContainText("No practiced words")
  await picker.selectOption("word_meaning")
  await expect(page.getByRole("alert")).toHaveCount(0)
  await expect(page.getByText(/No English subtitles needed/)).toBeVisible()
  await inspect(page)
  await button(page, "Start clips").press("Enter")
  await expect(page.getByRole("heading", { name: "What does 「学校」 mean in English?" })).toBeVisible()
  await expect(page.locator("main video")).toBeVisible()
  await page.keyboard.press("1")
  await expect(page.getByText("学校（がっこう） · school", { exact: true })).toBeVisible()
  const modes = await page.evaluate(() =>
    window.calls.filter((c) => c.path.endsWith("/clips/start")).map((c) => c.body.question_type),
  )
  assert.deepEqual(modes, ["familiar", "word_meaning"])
}

async function youtubeDiscovery(page) {
  // Simulate YouTube's iframe and API. Never request provider data in this suite.
  await page.route("https://www.youtube-nocookie.com/embed/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Player</title>" }),
  )
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
    window.YT={ Player:class {
      constructor(frame,options){options.events.onReady()}
      getCurrentTime(){return 43.5}
      pauseVideo(){}
      destroy(){}
    }}
    window.onYouTubeIframeAPIReady()`,
    }),
  )
  await visit(page, "/study/clips")
  const input = page.getByRole("searchbox", { name: "Find a playlist, channel or video" })
  await input.fill("anime stories")
  await input.press("Enter")
  await button(page, "More from Studio").click()
  await button(page, "Japanese stories").click()
  await button(page, "A walk to school").press("Enter")
  await button(page, "Use last 8 seconds").click()
  await expect(page.getByText("Selected 0:35.5 to 0:43.5.")).toBeVisible()
  await expect(page.getByLabel("Collection (optional)")).toHaveValue("Japanese stories")
  await page.getByText("Choose a line from Japanese subtitles").click()
  await page.getByLabel("Japanese subtitle file").setInputFiles({
    name: "example.vtt",
    mimeType: "text/vtt",
    buffer: Buffer.from(
      "WEBVTT\n\n00:20.000 --> 00:23.250\n学校に行く。\n\n00:24.000 --> 00:26.000\n送らない。",
    ),
  })
  await page.getByLabel("Choose a timed line").selectOption("0")
  await expect(page.getByLabel("Japanese line", { exact: true })).toHaveValue("学校に行く。")
  await inspect(page)
  await button(page, "Save moment").click()
  await expect(page.getByText(/Moment saved/)).toBeVisible()
  const actions = await page.evaluate(() =>
    window.calls.filter((c) => c.method === "post" && c.path.includes("/clips/")).map((c) => c.body),
  )
  assert.deepEqual(actions, [
    { kind: "search", value: "anime stories" },
    { kind: "channel", value: "UC0123456789012345678901" },
    { kind: "playlist", value: "PL1234567890" },
    {
      video: "abcdefghijk",
      start_ms: 20000,
      end_ms: 23250,
      japanese: "学校に行く。",
      english: null,
      series: "Japanese stories",
    },
  ])
  await button(page, "Choose another video").click()
  await expect(button(page, "A walk to school")).toBeVisible()
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(input).toHaveValue("")
  await expect(button(page, "A walk to school")).toHaveCount(0)
}

async function clipPlayback(page) {
  await visit(page, "/study/clips")
  await button(page, "Start clips").click()
  const prompt = page.getByRole("heading", { name: "Which line do you hear?" })
  await expect(prompt).toBeVisible()
  const auto = page.getByRole("switch", { name: "Autoplay clips" })
  await expect(auto).toBeChecked()
  const video = page.locator("main video")
  await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0)
  await page.keyboard.press("r")
  await page.keyboard.press("k")
  await expect.poll(() => video.evaluate((v) => v.paused)).toBe(true)
  const player = page.locator("main figure")
  await expect(player.getByRole("button")).toHaveCount(2)
  await expect(player.locator("select,input,video[controls]")).toHaveCount(0)
  await button(page, "Play clip").click()
  await button(page, "Pause clip").click()
  await expect.poll(() => video.evaluate((v) => v.paused)).toBe(true)
  await button(page, "Full screen").click()
  await button(page, "Exit full screen").click()
  await auto.click()
  const picker = page.getByRole("combobox", { name: "Furigana" })
  await expect(page.locator("main rt")).toHaveText(["い"])
  await picker.selectOption("all")
  await expect(page.locator("main rt")).toHaveText(["がっこう", "い"])
  const q = await prompt.boundingBox(),
    v = await video.boundingBox(),
    a = await page.getByRole("list", { name: "Answer choices" }).boundingBox()
  assert.ok(q.y + q.height <= v.y && q.y + q.height <= a.y)
  if (page.viewportSize().width >= 1200) assert.ok(v.width > 530 && v.x + v.width <= a.x)
  else assert.ok(a.y >= v.y + v.height)
  await inspect(page)
  await button(page, "Practice settings").click()
  await page.getByRole("combobox", { name: "Question", exact: true }).selectOption("word_reading")
  await button(page, "Start clips").click()
  await expect(auto).not.toBeChecked()
  await expect(video).toBeVisible()
  const switchBox = await auto.boundingBox(),
    menu = await picker.boundingBox()
  assert.ok(Math.abs(switchBox.y + switchBox.height / 2 - menu.y - menu.height / 2) < 2)
  await expect(picker).toHaveValue("all")
  await expect(page.locator("main h1 rt")).toHaveCount(0)
  assert.ok(await video.evaluate((v) => v.paused))
  await page.keyboard.press("1")
  await expect(button(page, "Save and finish")).toBeFocused()
  await expect(page.locator("main h1 rt")).toHaveText("がっこう")
}

async function checkTranscript(page) {
  await visit(page, "/study/clips")
  await expect(page.getByText("1 transcript needs checking")).toBeVisible()
  await expect(button(page, "Start clips")).toHaveCount(0)
  await expect(page.locator("main video")).toHaveCount(0)
  await button(page, "Check transcripts").press("Enter")
  const confirm = button(page, "Confirm for quizzes")
  await expect(confirm).toBeDisabled()
  await button(page, "Play clip").press("Enter")
  await page.getByLabel("Japanese transcript").fill("学校へ行く。")
  await page.getByLabel("English meaning (optional)").clear()
  await expect(confirm).toBeEnabled()
  await inspect(page)
  await confirm.press("Enter")
  await expect(page.getByText("All transcripts checked.")).toBeVisible()
  await expect(button(page, "Start clips")).toBeEnabled()
  assert.deepEqual(
    await page.evaluate(() => window.calls.filter((c) => c.method === "put").map((c) => c.patch)),
    [{ japanese: "学校へ行く。", english: null, updated_at: "2026-05-01T00:00:00Z" }],
  )
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(page.getByRole("heading", { name: "No clips synced yet" })).toBeVisible()
  await expect(page.getByText("All transcripts checked.")).toHaveCount(0)
}

export const clipCases = [
  ["clip transcript review before practice", { plan: "free", pendingClip: true }, checkTranscript],
  [
    "switching accounts clears study setup data before the first clip opens",
    { plan: "pro" },
    async (page) => {
      await visit(page, "/study")
      const reads = () =>
        page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/clips/library")).length)
      await expect.poll(reads).toBe(1)
      await page.evaluate(() => window.selectFixtureAccount("alternate"))
      await expect.poll(reads).toBe(2)
      await link(page, "Clips").click()
      await expect(page.getByRole("heading", { name: "No clips synced yet" })).toBeVisible()
      assert.equal(await reads(), 2)
    },
  ],
  [
    "data saver defers course, group and clip requests until the learner navigates",
    { plan: "pro" },
    async (page) => {
      await page.addInitScript(() =>
        Object.defineProperty(navigator, "connection", { value: { saveData: true } }),
      )
      await visit(page, "/study")
      await expect(link(page, "Review now")).toBeVisible()
      assert.deepEqual(
        await page.evaluate(() => window.calls.filter((c) => /\/(clips|groups|flashcards)\b/.test(c.path))),
        [],
      )
      await link(page, "Clips").click()
      await expect(button(page, "Start clips")).toBeEnabled()
    },
  ],
  [
    "clip review opens with only due items",
    { plan: "pro" },
    async (page) => {
      await visit(page, "/study/clips?review=due")
      await expect(page.getByLabel("Only clips due for review")).toBeChecked()
      await expect(button(page, "Start clips")).toBeDisabled()
    },
  ],
  [
    "clip playback, responsive reading order and account-level furigana",
    { plan: "pro", clipReadings: true },
    clipPlayback,
  ],
  [
    "YouTube playlists, one-tap capture, private subtitle selection and account change",
    { plan: "free" },
    youtubeDiscovery,
  ],
  [
    "clip vocabulary, English meanings and empty personal matches",
    { plan: "free", noPracticedWords: true },
    wordQuestions,
  ],
  ["per-server transcription consent and revocation", { plan: "basic" }, transcription],
  ["private clip retry, on-demand replay and account change", { plan: "free" }, privateClips],
]
