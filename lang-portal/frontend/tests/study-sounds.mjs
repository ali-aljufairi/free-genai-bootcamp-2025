import assert from "node:assert/strict"
import { test } from "node:test"
import {
  playStudySound,
  renderStudySound,
  sampleRate,
  setPronunciationActive,
  stopStudySound,
} from "../lib/study-sounds.ts"

test("study sounds have separate, short, unclipped phrases with quiet edges", () => {
  const lengths = new Set()
  for (const name of ["correct", "wrong", "retry", "complete"]) {
    const samples = renderStudySound(name)
    lengths.add(samples.length)
    assert.ok(samples.length < sampleRate)
    assert.ok(samples.every((sample) => Math.abs(sample) < 0.3))
    assert.ok(samples.some((sample) => sample > 0.08))
    assert.equal(samples[0], 0)
    assert.ok(Math.abs(samples.at(-1)) < 0.0001)
  }
  assert.equal(lengths.size, 4)
})

test("one gesture plays once and gives pronunciation priority", async (t) => {
  const media = { paused: true }
  let starts = 0
  let stops = 0
  let resumes = 0
  class AudioContext {
    state = "suspended"
    async resume() {
      this.state = "running"
      resumes++
    }
    createBuffer() {
      return { copyToChannel() {} }
    }
    createBufferSource() {
      return {
        connect() {},
        start() {
          starts++
        },
        stop() {
          stops++
        },
      }
    }
  }
  Object.assign(globalThis, {
    AudioContext,
    window: { AudioContext },
    document: { addEventListener() {}, querySelectorAll: () => [media] },
  })
  t.after(() => {
    stopStudySound()
    delete globalThis.AudioContext
    delete globalThis.window
    delete globalThis.document
  })
  await Promise.all([playStudySound("wrong"), playStudySound("wrong")])
  assert.equal(resumes, 1)
  assert.equal(starts, 1)
  setPronunciationActive(true)
  assert.equal(stops, 1)
  await playStudySound("wrong")
  await playStudySound("retry")
  setPronunciationActive(false)
  media.paused = false
  await playStudySound("wrong")
  await playStudySound("complete")
  assert.equal(starts, 1)
  media.paused = true
  await playStudySound("complete")
  assert.equal(starts, 2)
  stopStudySound()
  assert.equal(stops, 2)
})
