import "server-only"

export function voiceConfig() {
  const key = process.env.OPENAI_API_KEY?.trim()
  const instructions = process.env.OPENAI_PRONUNCIATION_INSTRUCTIONS?.trim()
  if (key && instructions && instructions.length <= 1000) return { key, instructions }
}

type VoiceConfig = NonNullable<ReturnType<typeof voiceConfig>>
const rate = 24000
const maxBytes = 12 * rate * 2

function wav(samples: Buffer[]) {
  const data = Buffer.concat(samples)
  const header = Buffer.alloc(44)
  header.write("RIFF")
  header.writeUInt32LE(data.length + 36, 4)
  header.write("WAVEfmt ", 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write("data", 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

function wording(text: string) {
  return text.normalize("NFKC").replace(/[\s。、！？,.!?「」]/gu, "")
}

export function pronounce({ key, instructions }: VoiceConfig, text: string, signal: AbortSignal) {
  return new Promise<Buffer<ArrayBuffer>>((resolve, reject) => {
    signal.throwIfAborted()
    // Node 24's built-in WebSocket accepts handshake headers in addition to the DOM overloads.
    const Socket = WebSocket as typeof WebSocket & {
      new (url: string, options: { headers: Record<string, string> }): WebSocket
    }
    const socket = new Socket("wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini", {
      headers: { Authorization: "Bearer " + key },
    })
    const chunks: Buffer[] = []
    let bytes = 0
    let transcript = ""
    function finish(audio?: Buffer<ArrayBuffer>) {
      signal.removeEventListener("abort", fail)
      socket.onmessage = socket.onerror = socket.onclose = null
      socket.close()
      if (audio) resolve(audio)
      else reject(new Error("Pronunciation unavailable"))
    }
    function fail() {
      finish()
    }
    signal.addEventListener("abort", fail, { once: true })
    socket.onerror = socket.onclose = fail
    socket.onmessage = ({ data }) => {
      try {
        const event = JSON.parse(data)
        switch (event.type) {
          case "session.created":
            socket.send(
              JSON.stringify({
                type: "response.create",
                response: {
                  conversation: "none",
                  instructions,
                  input: [{ type: "message", role: "user", content: [{ type: "input_text", text }] }],
                  output_modalities: ["audio"],
                  audio: { output: { format: { type: "audio/pcm", rate }, voice: "marin" } },
                  max_output_tokens: 320,
                },
              }),
            )
            break
          case "response.output_audio.delta": {
            if (
              typeof event.delta !== "string" ||
              event.delta.length > (maxBytes * 4) / 3 ||
              !/^[A-Za-z0-9+/]+={0,2}$/.test(event.delta)
            )
              return fail()
            const samples = Buffer.from(event.delta, "base64")
            bytes += samples.length
            if (bytes > maxBytes || samples.toString("base64") !== event.delta) return fail()
            chunks.push(samples)
            break
          }
          case "response.output_audio_transcript.done":
            transcript += event.transcript
            break
          case "response.done":
            if (
              event.response?.status !== "completed" ||
              !bytes ||
              bytes % 2 ||
              wording(transcript) !== wording(text)
            )
              return fail()
            finish(wav(chunks))
            break
          case "error":
            fail()
        }
      } catch {
        fail()
      }
    }
  })
}
