import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"
import {
  playStudySound,
  renderStudySound,
  sampleRate,
  setPronunciationActive,
  stopStudySound,
} from "../lib/study-sounds.ts"

const approvedPCM = {
  start: "04c1e547ba92610457bffc439f4beeb70b0e66241d5f48ee5b864dbc864b56ac",
  correct: "155f26ce50ac10a640797a4d2e435f0658dc4b74e460b96ee7554913cfdfac90",
  wrong: "18d548964fd9ee9c98d8a8d0ea31d10354b9f5ca0f9bcfcb3bceaaab0c4647fb",
  retry: "c8de36a35d37eae654221a3d64b26f5312aaaf37511498c289f5ddfdca39cbb6",
  complete: "20409ab55b960887eea7903b70718babc9703afa4fd612c2a996e3de1085ae1c",
  saved: "4875e9b8e3da68a339f7645a0f878250de1659e1b53155d679c214ffd38d2fa4",
  error: "2fbb6fa279fe7f96c732d14268978ee2bd42541bde7ed8d49e84103d5c1630d4",
  notification: "8b91e9d5a5d15df1f8092fdf199a839e5d3f06bbb40b8fd80501873df52c66ad",
  message: "20219f84a105cdd9368e832d68afd2e53210c0aaad5a7290bd6615de3969b497",
  purchase: "ee67625153d9d56ab5112b823b0bd4ff1bb40628de9194a130f975db83d02924",
  equip: "05a598305a204dfd5d4817dbcd31a1998d378b4b4c0c07343be6b6592f129ce0",
  unlock: "394ae09bacc4c1edece969ebc57f9b21334de21106ee265d39f25fa0f3c277ef",
}
const cues = Object.keys(approvedPCM)

test("study sounds match the approved 48 kHz, 16-bit recordings", () => {
  for (const [name, digest] of Object.entries(approvedPCM)) {
    const pcm = Int16Array.from(renderStudySound(name), (sample) => Math.round(sample * 32767))
    assert.equal(createHash("sha256").update(pcm).digest("hex"), digest, name)
  }
})

function level(samples) {
  return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
}

test("the twelve cues are distinct, short and unclipped at 48 kHz", () => {
  assert.equal(sampleRate, 48000)
  const lengths = new Set()
  for (const name of cues) {
    const samples = renderStudySound(name)
    lengths.add(samples.length)
    assert.ok(samples.length < sampleRate, name)
    assert.ok(
      samples.every((sample) => Math.abs(sample) < 0.3),
      name,
    )
    assert.ok(
      samples.some((sample) => sample > 0.08),
      name,
    )
    assert.ok(level(samples) > 0.018 && level(samples) < 0.05, name)
    assert.equal(samples[0], 0)
    assert.equal(samples.at(-1), 0)
    assert.deepEqual(samples, renderStudySound(name))
  }
  assert.equal(lengths.size, cues.length)
  assert.ok(level(renderStudySound("retry")) < level(renderStudySound("wrong")))
  assert.ok(level(renderStudySound("message")) < level(renderStudySound("notification")))
})

function windowAt(samples, startMs, lengthMs) {
  const start = Math.round((startMs * sampleRate) / 1000)
  return samples.subarray(start, start + Math.round((lengthMs * sampleRate) / 1000))
}

function pitchStrength(samples, frequency) {
  const step = (2 * Math.PI * frequency) / sampleRate
  let real = 0
  let imaginary = 0
  for (let i = 0; i < samples.length; i++) {
    real += samples[i] * Math.cos(step * i)
    imaginary += samples[i] * Math.sin(step * i)
  }
  return Math.hypot(real, imaginary) / samples.length
}

test("correct and missed answers resolve in opposite directions, while failed saves tap twice", () => {
  const correct = renderStudySound("correct")
  const wrong = renderStudySound("wrong")
  const lowD = 293.66
  const highD = 587.33
  const opening = (samples, pitch) => pitchStrength(windowAt(samples, 0, 75), pitch)
  const resolution = (samples, pitch) => pitchStrength(windowAt(samples, 160, 75), pitch)
  assert.ok(opening(correct, 392) > resolution(correct, 392) * 2)
  assert.ok(resolution(correct, highD) > opening(correct, highD) * 2)
  assert.ok(opening(wrong, 466.16) > resolution(wrong, 466.16) * 2)
  assert.ok(resolution(wrong, lowD) > opening(wrong, lowD) * 2)

  const error = renderStudySound("error")
  const pause = level(windowAt(error, 120, 40))
  assert.ok(level(windowAt(error, 0, 40)) > pause * 4)
  assert.ok(level(windowAt(error, 165, 40)) > pause * 4)
})

test("playback cancels stale starts, softens interruptions and prioritizes spoken Japanese", async (t) => {
  const media = { paused: true }
  const speech = { speaking: false, pending: false }
  const sources = []
  const stops = []
  const ramps = []
  const buffers = []
  const events = new Map()
  let resumes = 0
  let disconnected = 0
  class AudioContext {
    state = "suspended"
    currentTime = 0
    async resume() {
      this.state = "running"
      resumes++
    }
    createBuffer(channels, length, rate) {
      return {
        copyToChannel(samples) {
          buffers.push([channels, length, rate, samples.length])
        },
      }
    }
    createGain() {
      return {
        connect() {},
        disconnect() {
          disconnected++
        },
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime(value, end) {
            ramps.push([value, end])
          },
        },
      }
    }
    createBufferSource() {
      return {
        context: this,
        connect() {},
        disconnect() {
          disconnected++
        },
        start() {
          sources.push(this)
        },
        stop(end) {
          stops.push(end)
        },
      }
    }
  }
  Object.assign(globalThis, {
    AudioContext,
    window: { AudioContext, speechSynthesis: speech },
    document: {
      hidden: false,
      addEventListener(event, run) {
        events.set(event, run)
      },
      querySelectorAll: () => [media],
    },
  })
  t.after(() => {
    setPronunciationActive(false)
    stopStudySound()
    delete globalThis.AudioContext
    delete globalThis.window
    delete globalThis.document
  })
  const pending = playStudySound("saved")
  stopStudySound()
  await pending
  assert.equal(resumes, 1)
  assert.equal(sources.length, 0)
  await Promise.all([playStudySound("wrong"), playStudySound("wrong")])
  assert.equal(sources.length, 1)
  setPronunciationActive(true)
  assert.deepEqual(stops, [0.007])
  assert.deepEqual(ramps, [[0, 0.007]])
  await playStudySound("wrong")
  await playStudySound("retry")
  setPronunciationActive(false)
  media.paused = false
  await playStudySound("wrong")
  await playStudySound("complete")
  media.paused = true
  speech.pending = true
  await playStudySound("notification")
  speech.pending = false
  speech.speaking = true
  await playStudySound("message")
  speech.speaking = false
  document.hidden = true
  await playStudySound("error")
  assert.equal(sources.length, 1)
  document.hidden = false
  await playStudySound("notification")
  await playStudySound("purchase")
  sources[1].onended()
  assert.equal(disconnected, 2)
  events.get("play")()
  assert.equal(stops.length, 3)
  await playStudySound("notification")
  events.get("visibilitychange")()
  assert.equal(stops.length, 4)
  assert.equal(sources.length, 4)
  assert.equal(buffers.length, 3)
  assert.ok(
    buffers.every(
      ([channels, length, rate, samples]) => channels === 1 && length === samples && rate === 48000,
    ),
  )
})
