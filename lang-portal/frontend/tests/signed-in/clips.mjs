import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, link, visit } from "./browser.mjs"

async function privateClips(page) {
  await visit(page, "/study")
  await link(page, "Clips").click()
  await expect(page.getByRole("heading", { name: "Your media servers" })).toBeVisible()
  await expect(page.getByText(/Private servers work/)).toBeVisible()
  await inspect(page)

  const starts = () => page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/clips/start")).length)
  const requests = () => page.evaluate(() => window.calls.filter((c) => c.path.endsWith("/playback")).length)
  const video = page.locator("main video")
  await button(page, "Start clips").click()
  await expect(video).toBeVisible()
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
  await button(page, "Preview").click()
  await expect(page.getByRole("alert")).toContainText("YouTube")
}

export const clipCases = [
  ["private clip retry, on-demand replay and account change", { plan: "free" }, privateClips],
]
