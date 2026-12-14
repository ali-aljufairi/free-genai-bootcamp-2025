import assert from "node:assert/strict"
import { test } from "node:test"
import { clock, embedSource, linkStart, parseTime, videoId } from "./youtube.ts"

test("parseTime reads the ways people type a time", () => {
  assert.equal(parseTime("83"), 83_000)
  assert.equal(parseTime("1:23"), 83_000)
  assert.equal(parseTime(" 1:23.5 "), 83_500)
  assert.equal(parseTime("1:02:03"), 3_723_000)
  assert.equal(parseTime("1m23s"), 83_000)
  assert.equal(parseTime("1h2m3s"), 3_723_000)
  assert.equal(parseTime("45s"), 45_000)
  for (const bad of ["", "abc", "1:75", "1::2", "-5", "1:2:3:4", "m"]) {
    assert.equal(parseTime(bad), null, bad)
  }
})

test("linkStart reads the start a YouTube link carries", () => {
  assert.equal(linkStart("https://youtu.be/dQw4w9WgXcQ?t=83"), 83_000)
  assert.equal(linkStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m23s"), 83_000)
  assert.equal(linkStart("https://www.youtube.com/embed/dQw4w9WgXcQ?start=12"), 12_000)
  assert.equal(linkStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), null)
  assert.equal(linkStart("not a link"), null)
})

test("clock formats short and long times", () => {
  assert.equal(clock(5_000), "0:05")
  assert.equal(clock(61_900), "1:01")
  assert.equal(clock(3_723_000), "1:02:03")
})

test("embedSource only plays moments in YouTube's privacy-enhanced player", () => {
  const url = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
  assert.equal(
    embedSource(url, 61_000, 63_500),
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=61&end=64&rel=0&playsinline=1",
  )
  assert.equal(embedSource(url, 0, 200).includes("start=0&end=1"), true)
  assert.equal(embedSource("https://www.youtube.com/embed/dQw4w9WgXcQ", 0, 2_000), null)
  assert.equal(embedSource("https://www.youtube-nocookie.com/embed/x/../evil", 0, 2_000), null)
  assert.equal(embedSource("https://example.com/clip.mp4", 0, 2_000), null)
})

test("videoId reads YouTube links and refuses other sites", () => {
  const id = "dQw4w9WgXcQ"
  for (const link of [
    id,
    "https://youtu.be/dQw4w9WgXcQ?t=5",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x",
    "youtube.com/shorts/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ]) {
    assert.equal(videoId(link), id, link)
  }
  for (const link of [
    "",
    "https://evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://user@youtube.com/watch?v=dQw4w9WgXcQ",
    "ftp://youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/channel/dQw4w9WgXcQ",
  ]) {
    assert.equal(videoId(link), null, link)
  }
})
