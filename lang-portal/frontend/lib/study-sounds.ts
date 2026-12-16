type PartialTone = [ratio: number, gain: number, decay: number]
type Voice = {
  attackMs: number
  strike: number
  tension: number
  partials: PartialTone[]
}

const koto: Voice = {
  attackMs: 0.96,
  strike: 0.79,
  tension: 0.017,
  partials: [
    [1, 0.74, 2.42],
    [1.006, 0.22, 2.83],
    [2.002, 0.52, 4.22],
    [3.007, 0.39, 5.14],
    [4.017, 0.225, 6.48],
    [5.022, 0.21, 8],
    [6.046, 0.12, 9],
    [8.081, -0.086, 18],
    [9.145, -0.108, 17],
    [10.18, -0.097, 25],
    [11.21, -0.065, 18],
    [13.37, -0.051, 27],
  ],
}

const furin: Voice = {
  attackMs: 2.4,
  strike: 0.28,
  tension: 0,
  partials: [
    [1, 0.76, 2.5],
    [1.005, 0.36, 3.5],
    [2.39, 0.29, 4.2],
    [2.406, 0.108, 5.1],
    [4.19, 0.16, 7],
    [6.32, 0.095, 12],
    [8.95, 0.045, 17],
  ],
}

const bamboo: Voice = {
  attackMs: 0.45,
  strike: 0.34,
  tension: 0.068,
  partials: [
    [1, 1, 5.2],
    [1.52, 0.38, 9],
    [2.76, 0.23, 14],
    [4.18, 0.17, 19],
    [6.3, 0.11, 24],
  ],
}

const taiko: Voice = {
  attackMs: 1,
  strike: 0.41,
  tension: 0.38,
  partials: [
    [1, 1, 3.9],
    [1.59, 0.57, 5],
    [2.14, 0.36, 7],
    [2.65, 0.22, 10],
    [3.63, 0.16, 17],
    [5.08, 0.09, 28],
  ],
}

type Note = [
  startMs: number,
  frequency: number,
  lengthMs: number,
  gain: number,
  voice: Voice,
  bendSemitones?: number,
]
const d3 = 146.83
const a3 = 220
const d4 = 293.66
const g4 = 392
const a4 = 440
const bb4 = 466.16
const d5 = 587.33
const g5 = 783.99
const a5 = 880
const d6 = 1174.66

const phrases = {
  correct: [
    [0, g4, 232, 0.058, koto],
    [41, a4, 244, 0.069, koto, 1],
    [148, d5, 373, 0.083, koto],
    [150, d4, 312, 0.04, koto],
    [177, a5, 353, 0.045, furin],
  ],
  wrong: [
    [0, bb4, 224, 0.063, koto, -1],
    [121, d4, 276, 0.068, koto],
    [129, a3, 245, 0.082, taiko],
  ],
  retry: [
    [0, a4, 129, 0.07, bamboo],
    [94, g4, 233, 0.074, koto],
  ],
  complete: [
    [0, d3, 292, 0.088, taiko],
    [17, d4, 444, 0.06, koto],
    [127, g4, 284, 0.077, koto],
    [211, a4, 305, 0.079, koto, 1],
    [350, d3, 362, 0.065, taiko],
    [378, d5, 485, 0.073, koto],
    [416, a5, 461, 0.046, furin],
  ],
  notification: [
    [0, d6, 702, 0.081, furin],
    [12, d5, 351, 0.037, bamboo],
    [221, a5, 434, 0.035, furin],
  ],
  error: [
    [0, d4, 130, 0.101, bamboo],
    [8, d3, 174, 0.088, taiko],
    [165, d4, 156, 0.107, bamboo],
    [171, d3, 253, 0.104, taiko],
  ],
  saved: [
    [0, d4, 131, 0.121, bamboo],
    [52, a4, 270, 0.072, koto],
  ],
  purchase: [
    [0, g5, 195, 0.063, koto],
    [76, a5, 319, 0.064, furin],
    [164, d6, 390, 0.057, furin],
    [154, d5, 279, 0.075, koto],
  ],
  equip: [
    [0, a5, 101, 0.098, bamboo],
    [54, g4, 133, 0.131, bamboo],
  ],
  unlock: [
    [0, a3, 380, 0.077, koto],
    [66, d4, 326, 0.072, koto],
    [121, g4, 309, 0.069, koto],
    [172, a4, 299, 0.064, koto, 1],
    [239, bb4, 232, 0.054, koto],
    [288, d5, 390, 0.066, koto],
    [344, g5, 315, 0.049, koto],
    [422, d3, 364, 0.084, taiko],
    [436, a5, 455, 0.053, furin],
    [448, d5, 451, 0.073, koto],
  ],
  start: [
    [0, d3, 282, 0.1, taiko],
    [11, d4, 365, 0.069, koto],
    [152, g4, 302, 0.064, koto],
    [209, a4, 379, 0.072, koto, 1],
  ],
  message: [
    [0, d5, 183, 0.062, koto],
    [90, g5, 341, 0.069, furin],
  ],
} satisfies Record<string, Note[]>

export type StudySound = keyof typeof phrases
export const sampleRate = 48000

const samplesFor = (ms: number) => Math.round((ms * sampleRate) / 1000)
const earlyReflection = samplesFor(23)
const lateReflection = samplesFor(69)
const release = samplesFor(74)
const period = 2048
const sine = Float32Array.from({ length: period + 1 }, (_, i) => Math.sin((i * 2 * Math.PI) / period))

function contactNoise(samples: Float32Array, volume: number) {
  const decay = Math.exp(-1 / samplesFor(9))
  const length = Math.min(samples.length, samplesFor(37))
  let seed = samples.length
  let lowPass = 0
  let bass = 0
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    lowPass += 0.55 * (seed / 2147483648 - lowPass)
    bass += 0.09 * (lowPass - bass)
    samples[i] = (lowPass - bass) * volume
    volume *= decay
  }
}

function pitchCurve(length: number, frequency: number, tension: number, semitones: number) {
  const phases = new Float64Array(length)
  const step = (period * frequency) / sampleRate
  const pull = 2 ** (semitones / 12) - 1
  const decay = Math.exp(-1 / samplesFor(14))
  let phase = 0
  for (let i = 0; i < length; i++) {
    const press = Math.min(1, Math.max(0, (i / length - 0.11) / 0.2))
    phase += step * (1 + tension + pull * press * press * (3 - 2 * press))
    phases[i] = phase
    tension *= decay
  }
  return phases
}

function oscillator(position: number) {
  const index = Math.floor(position)
  const slot = index & (period - 1)
  return sine[slot] + (position - index) * (sine[slot + 1] - sine[slot])
}

function renderNote([, frequency, duration, volume, voice, bend = 0]: Note) {
  const length = samplesFor(duration)
  const attack = samplesFor(voice.attackMs)
  const strike = new Float32Array(length)
  const phases = pitchCurve(length, frequency, voice.tension, bend)
  contactNoise(strike, volume * voice.strike)

  for (const [ratio, gain, decay] of voice.partials) {
    const angle = ratio * (ratio + 3.1) * (period / (2 * Math.PI))
    const damping = Math.exp(-decay / length)
    let level = volume * gain
    for (let i = 0; i < length; i++) {
      strike[i] += level * oscillator(ratio * phases[i] + angle)
      level *= damping
    }
  }
  if (voice === koto) {
    const echo = samplesFor(6.4)
    for (let i = echo; i < length; i++) strike[i] += strike[i - echo] * 0.16
  }
  for (let i = 0; i < length; i++) {
    const envelope = Math.min(1, i / attack, (length - i - 1) / release)
    strike[i] *= 0.5 - 0.5 * Math.cos(Math.PI * envelope)
  }
  return strike
}

export function renderStudySound(sound: StudySound) {
  const notes = phrases[sound]
  const end = Math.max(...notes.map(([start, , duration]) => start + duration))
  const output = new Float32Array(samplesFor(end) + lateReflection)
  for (const note of notes) {
    const offset = samplesFor(note[0])
    const strike = renderNote(note)
    for (let i = 0; i < strike.length; i++) {
      const at = offset + i
      output[at] += strike[i]
      output[at + earlyReflection] += strike[i] * 0.183
      output[at + lateReflection] += strike[i] * 0.122
    }
  }
  return output
}

const buffers = new Map<StudySound, AudioBuffer>()
let context: AudioContext | undefined
let current: { source: AudioBufferSourceNode; gain: GainNode } | undefined
let last: { sound: StudySound; at: number } | undefined
let pending = 0
let pronunciation = false

function fadeOut() {
  if (!current) return
  const { source, gain } = current
  current = undefined
  const now = source.context.currentTime
  const end = now + 0.007
  gain.gain.setValueAtTime(1, now)
  gain.gain.linearRampToValueAtTime(0, end)
  source.stop(end)
}

export function stopStudySound() {
  pending++
  fadeOut()
  last = undefined
}

export function setPronunciationActive(active: boolean) {
  pronunciation = active
  if (active) stopStudySound()
}

function busy() {
  return (
    document.hidden ||
    pronunciation ||
    window.speechSynthesis?.speaking ||
    window.speechSynthesis?.pending ||
    Array.from(document.querySelectorAll<HTMLMediaElement>("audio,video")).some(
      (clip) => !clip.paused && !clip.ended,
    )
  )
}

export async function playStudySound(sound: StudySound) {
  if (typeof window === "undefined" || !window.AudioContext || busy()) return
  const now = performance.now()
  if (last?.sound === sound && now - last.at < 100) return
  try {
    if (context?.state !== "running" && navigator.userActivation?.isActive === false) return
    if (!context || context.state === "closed") {
      context = new AudioContext()
      document.addEventListener("play", stopStudySound, true)
      document.addEventListener("visibilitychange", stopStudySound)
    }
    const ticket = ++pending
    last = { sound, at: now }
    if (context.state !== "running") await context.resume()
    if (ticket !== pending || busy() || performance.now() - now > 1100) return
    let buffer = buffers.get(sound)
    if (!buffer) {
      const samples = renderStudySound(sound)
      buffer = context.createBuffer(1, samples.length, sampleRate)
      buffer.copyToChannel(samples, 0)
      buffers.set(sound, buffer)
    }
    fadeOut()
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    source.connect(gain)
    gain.connect(context.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (current?.source === source) current = undefined
    }
    source.start()
    current = { source, gain }
  } catch {
    last = undefined
  }
}
