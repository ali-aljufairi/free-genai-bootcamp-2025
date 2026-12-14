import assert from "node:assert/strict"
import { test } from "node:test"
import {
  clock,
  embedSource,
  linkStart,
  parseTime,
  videoId,
  recentMoment,
  subtitleLines,
  youtubeDestination,
} from "./youtube.ts"

test("playlist discovery accepts keywords, handles and public YouTube links only", () => {
  assert.deepEqual(youtubeDestination("anime stories"), { kind: "search", value: "anime stories" })
  for (const value of ["@Studio", "https://youtube.com/@Studio/playlists", "youtube.com/@Studio"]) {
    assert.deepEqual(youtubeDestination(value), { kind: "channel", value: "@Studio" })
  }
  assert.deepEqual(youtubeDestination("https://www.youtube.com/playlist?list=PL1234567890"), {
    kind: "playlist",
    value: "PL1234567890",
  })
  assert.deepEqual(youtubeDestination("https://youtu.be/abcdefghijk?t=20"), {
    kind: "video",
    value: "abcdefghijk",
    start: 20000,
  })
  for (const bad of [
    "https://example.org/@Studio",
    "https://youtube.com.evil.example/playlist?list=PL1234567890",
    "@br/oken",
    "https://other@youtube.com/@Studio",
    "https://youtube.com/playlist?list=../other",
    "",
  ])
    assert.equal(youtubeDestination(bad), null)
})

test("one-tap capture keeps the last eight seconds and never runs before zero", () => {
  assert.deepEqual(recentMoment(70.25), { start: "1:02.25", end: "1:10.25" })
  assert.deepEqual(recentMoment(1.1), { start: "0:00", end: "0:01.1" })
  for (const value of [NaN, Infinity, 0.49, -1]) assert.equal(recentMoment(value), null)
})

test("local SRT and VTT keep timed Japanese lines and ignore duplicates, bad timings and metadata", () => {
  assert.deepEqual(
    subtitleLines(
      "1\r\n00:00:03,500 --> 00:00:05,250\r\n学校です。\r\n\r\n2\r\n00:00:07,500 --> 00:00:09,250\r\n学校です。",
    ),
    [{ start: "0:03.5", end: "0:05.25", japanese: "学校です。" }],
  )
  assert.deepEqual(
    subtitleLines(
      "WEBVTT\n\nNOTE metadata\n00:00.000 --> 00:05.000\n一\n\n00:09.000 --> 00:11.001 position:40%\n<ruby>先生<rt>せんせい</rt></ruby>です\n\n00:12.000 --> 00:55.000\n長い\n\n00:13.000 --> 00:14.000\nEnglish only\n\n00:15.000 --> 00:15.001\n短い",
    ),
    [{ start: "0:09", end: "0:11.001", japanese: "先生です" }],
  )
})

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
