import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, origin, visit } from "./browser.mjs"

async function syntheticMicrophone(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        window.calls.push({ method: "microphone" })
        const context = new AudioContext()
        const tone = context.createOscillator()
        const destination = context.createMediaStreamDestination()
        tone.connect(destination)
        tone.start()
        window.syntheticMic = destination.stream.getAudioTracks()[0]
        return destination.stream
      },
    })
  })
}

const retry = (page) => button(page, "Retry save")
const leave = (page) => button(page, "Leave without saving")
const requests = (page) => page.evaluate(() => window.calls)
const saves = (calls, path) => calls.filter((c) => c.path === path).map((c) => c.body)

async function record(page, label) {
  await button(page, label).click()
  await expect(page.getByRole("timer")).toHaveText("0:01")
  await button(page, "Stop recording").click()
}

async function speech(page) {
  const path = "/api/speech-study/save"
  await syntheticMicrophone(page)
  let uploads = 0
  await page.route(origin + "/api/transcribe", (route) => {
    uploads++
    return route.fulfill({ json: { text: "窓辺に猫がいます。" } })
  })
  await visit(page, "/study/speech/reused-link")
  await record(page, "Start recording")
  await expect(retry(page)).toBeInViewport({ ratio: 1 })
  await expect(page.getByText("窓辺に猫がいます。")).toBeVisible()
  await expect(page.getByText("You used に correctly.")).toBeVisible()
  await expect(page.getByAltText("Illustration of your spoken description")).toBeVisible()
  await expect(button(page, "Complete session")).toHaveCount(0)
  await expect(button(page, "Record again")).toHaveCount(0)
  await inspect(page)
  await retry(page).click()
  await expect(page.getByText("Session saved", { exact: true })).toBeVisible()
  const calls = await requests(page)
  const saved = saves(calls, path)
  assert.equal(saved.length, 2)
  assert.deepEqual(saved[0], saved[1])
  assert.ok(saved[0].session_id)
  assert.equal(saved[0].transcription, "窓辺に猫がいます。")
  assert.equal(uploads, 1)
  assert.equal(calls.filter((c) => c.method === "microphone").length, 1)
  for (const provider of ["/api/generate-image", "/api/analyze-speech"]) {
    assert.equal(calls.filter((c) => c.path === provider).length, 1)
  }

  await record(page, "Record again")
  await expect(retry(page)).toBeVisible()
  const next = saves(await requests(page), path)
  assert.equal(next.length, 3)
  assert.notEqual(next[2].session_id, saved[0].session_id)
  await leave(page).click()
  await expect(page).toHaveURL(origin + "/dashboard")
  assert.equal(saves(await requests(page), path).length, 3)
}

const room = {
  id: "synthetic-room",
  webCallUrl: "https://fixture.daily.co/room",
  transport: { callToken: "join-only" },
}

async function interceptRoom(page, response = room) {
  const sent = []
  await page.route(origin + "/api/companion-study/call", async (route) => {
    const req = route.request()
    const headers = await req.allHeaders()
    sent.push({
      method: req.method(),
      origin: headers.origin,
      token: headers.authorization,
      body: req.postDataJSON(),
    })
    await route.fulfill({ json: response })
  })
  return sent
}

async function conversation(page) {
  const path = "/api/companion-study/save"
  await syntheticMicrophone(page)
  const sent = await interceptRoom(page)
  let firstCallId
  for (const [index, name] of ["Casual Talk", "Job Interview", "Keigo", "Angry Customer"].entries()) {
    const attempt = index + 1
    await visit(page, "/study/companion-study/reused-link")
    await page.getByText(name, { exact: true }).click()
    const assistantId = await page.locator('input[name="scenario"]:checked').inputValue()
    await button(page, "Start call").click()
    await expect(page.getByRole("timer")).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole("heading", { name: "Conversation", exact: true })).toBeInViewport({
      ratio: 1,
    })
    assert.equal(sent.length, attempt)
    assert.deepEqual(sent[attempt - 1], {
      method: "POST",
      origin,
      token: "Bearer synthetic-learner",
      body: { assistantId },
    })
    const joined = (await requests(page)).find((call) => call.method === "call")
    assert.deepEqual(joined, {
      method: "call",
      url: room.webCallUrl,
      token: "join-only",
      microphone: true,
      video: false,
      avoidEval: true,
    })
    if (attempt === 1) {
      await page.evaluate(() => window.dailyNetwork("interrupted"))
      await expect(page.getByText("Reconnecting…")).toBeVisible()
      await page.evaluate(() => window.dailyNetwork("connected"))
      await expect(page.getByText("Connected", { exact: true })).toBeVisible()
    }
    await button(page, "End call").click()
    assert.equal(await page.evaluate(() => window.syntheticMic.readyState), "ended")
    assert.equal(sent.length, attempt)
    await expect(retry(page)).toBeInViewport({ ratio: 1 })
    if (await button(page, "Show transcript").count()) await button(page, "Show transcript").click()
    await expect(page.getByRole("log")).toContainText("猫を見ました。")
    await expect(page.getByRole("log")).toContainText("何を見ましたか？")
    await expect(button(page, "Start call")).toHaveCount(0)
    await inspect(page)
    const first = saves(await requests(page), path)[0]
    assert.ok(first.session_id)
    assert.equal(first.assistant_id, assistantId)
    assert.equal(first.user_transcript, "猫を見ました。")
    assert.equal(first.assistant_transcript, "何を見ましたか？")
    if (attempt === 1) {
      await retry(page).click()
      await expect(page).toHaveURL(origin + "/study")
      const calls = await requests(page)
      const saved = saves(calls, path)
      assert.deepEqual(saved, [first, first])
      for (const action of ["call", "microphone"])
        assert.equal(calls.filter((c) => c.method === action).length, 1)
      firstCallId = first.session_id
    } else {
      assert.notEqual(first.session_id, firstCallId)
      await leave(page).click()
      await expect(page).toHaveURL(origin + "/study")
      assert.equal(saves(await requests(page), path).length, 1)
    }
  }
  assert.equal(new Set(sent.map(({ body }) => body.assistantId)).size, 4)
}

async function declined(page) {
  await syntheticMicrophone(page)
  const sent = await interceptRoom(page, {
    success: false,
    code: "VOICE_DECLINED",
    error: "The voice service declined this scenario.",
  })
  await visit(page, "/study/companion-study/declined")
  await page.getByText("Job Interview", { exact: true }).click()
  await button(page, "Start call").click()
  await expect(page.getByRole("alert")).toHaveText("The voice service declined this scenario.")
  assert.equal(sent.length, 1)
  assert.equal(sent[0].body.assistantId, await page.locator('input[name="scenario"]:checked').inputValue())
  assert.equal(await page.evaluate(() => window.syntheticMic.readyState), "ended")
  assert.ok(
    !(await requests(page)).some(
      (call) => call.method === "call" || call.path === "/api/companion-study/save",
    ),
  )
  await expect(button(page, "Start call")).toBeFocused()
  await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 })
  await inspect(page)
}

async function denied(page) {
  const sent = await interceptRoom(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        throw new DOMException("Permission denied", "NotAllowedError")
      },
    })
  })
  await visit(page, "/study/companion-study/denied")
  await button(page, "Start call").click()
  await expect(page.getByRole("alert")).toContainText("Allow microphone access")
  assert.equal(sent.length, 0)
  await expect(button(page, "Start call")).toBeEnabled()
}

async function cancelled(page) {
  await syntheticMicrophone(page)
  const release = Promise.withResolvers()
  let count = 0
  await page.route(origin + "/api/companion-study/call", async (route) => {
    count++
    await release.promise
    await route.fulfill({ json: room })
  })
  await visit(page, "/study/companion-study/cancel")
  await button(page, "Start call").click()
  try {
    await expect.poll(() => count).toBe(1)
    await button(page, "Cancel call").click()
  } finally {
    release.resolve()
  }
  await expect(page).toHaveURL(origin + "/study")
  assert.equal(await page.evaluate(() => window.syntheticMic.readyState), "ended")
  assert.equal(count, 1)
  assert.ok(
    !(await requests(page)).some(
      (call) => call.method === "call" || call.path === "/api/companion-study/save",
    ),
  )
}

export const voiceCases = [
  ["a denied microphone never creates a conversation", {}, denied],
  ["cancelling an in-flight conversation cannot join, retry or save", {}, cancelled],
  ["declined conversation releases the microphone and never retries, joins or saves", {}, declined],
  [
    "speech save retry reuses results and a new recording gets a new ID",
    { voiceSaves: ["error", "ok", "mismatch"] },
    speech,
  ],
  [
    "all four conversation scenarios join once and keep the same room on a network interruption and save retry",
    { voiceSaves: ["error", "ok"] },
    conversation,
  ],
]
