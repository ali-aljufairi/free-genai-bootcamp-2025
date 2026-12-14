type Note = [start: number, frequency: number, duration: number, volume: number]

const phrases = {
  correct: [
    [0, 587.33, 0.32, 0.14],
    [0.078, 880, 0.36, 0.12],
  ],
  wrong: [
    [0, 392, 0.17, 0.12],
    [0, 587.33, 0.12, 0.032],
    [0.118, 246.94, 0.29, 0.145],
    [0.118, 369.99, 0.24, 0.034],
  ],
  retry: [
    [0, 493.88, 0.2, 0.105],
    [0.093, 392, 0.29, 0.095],
  ],
  complete: [
    [0, 440, 0.38, 0.105],
    [0.088, 587.33, 0.4, 0.13],
    [0.181, 739.99, 0.39, 0.112],
    [0.31, 1174.66, 0.49, 0.1],
  ],
} satisfies Record<string, Note[]>

export type StudySound = keyof typeof phrases
export const sampleRate = 24000

export function renderStudySound(sound: StudySound) {
  const notes = phrases[sound]
  const end = Math.max(...notes.map(([start, , duration]) => start + duration))
  const samples = new Float32Array(Math.ceil(sampleRate * end))
  for (const [start, frequency, duration, volume] of notes) {
    const offset = Math.round(start * sampleRate)
    for (let i = 0; i < Math.floor(duration * sampleRate); i++) {
      const t = i / sampleRate
      const phase = 2 * Math.PI * frequency * t
      const attack = Math.sin((Math.min(1, t / 0.006) * Math.PI) / 2) ** 2
      const release = (1 - t / duration) ** 3
      const wood = Math.sin(phase * 2.01) * 0.26 + Math.sin(phase * 4.12) * 0.13
      const ring = Math.sin(phase) + 0.19 * Math.sin(phase * 1.5)
      samples[offset + i] += volume * attack * release * (ring + wood * Math.exp(-35 * t))
    }
  }
  return samples
}

const buffers = new Map<StudySound, AudioBuffer>()
let context: AudioContext | undefined
let current: AudioBufferSourceNode | undefined
let last: { sound: StudySound; at: number } | undefined
let pending = 0
let pronunciation = false

export function stopStudySound() {
  pending++
  current?.stop()
  current = undefined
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
    if (ticket !== pending || busy() || performance.now() - now > 500) return
    let buffer = buffers.get(sound)
    if (!buffer) {
      const samples = renderStudySound(sound)
      buffer = context.createBuffer(1, samples.length, sampleRate)
      buffer.copyToChannel(samples, 0)
      buffers.set(sound, buffer)
    }
    current?.stop()
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.onended = () => {
      source.disconnect()
      if (current === source) current = undefined
    }
    source.start()
    current = source
  } catch {
    last = undefined
  }
}
