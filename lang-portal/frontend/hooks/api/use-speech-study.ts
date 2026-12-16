"use client"

import { useEffect, useRef, useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { useVoiceSave } from "@/hooks/api/use-voice-save"
import type RecordRTC from "recordrtc"
import { useApiClient } from "@/hooks/useApiClient"

type Phase = "idle" | "opening" | "recording" | "transcribing" | "reviewing" | "done"
type Recording = {
  sessionId: string
  stream: MediaStream
  recorder: RecordRTC
  context: AudioContext
  timer: ReturnType<typeof setInterval>
  startedAt: number
}
type Clip = { sessionId: string; blob: Blob; url: string; duration: number }
type TranscriptResponse = { text: string } | { error: string; code?: string }
type GeneratedScene = { imageUrl: string; model?: string }

function micError(error: unknown) {
  const name = error instanceof Error ? error.name : ""
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Allow microphone access in your browser’s site settings, then try again."
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone found. Connect a microphone and try again."
    case "NotReadableError":
    case "TrackStartError":
      return "Close other apps using your microphone and try again."
    case "OverconstrainedError":
      return "Your microphone doesn’t support these settings. Try another input device."
    default:
      return "Couldn’t start recording. Check your microphone and try again."
  }
}

function releaseRecording(recording: Recording) {
  clearInterval(recording.timer)
  recording.stream.getTracks().forEach((track) => track.stop())
  void recording.context.close().catch(() => {})
  recording.recorder.destroy()
}

function encodeRecording(recorder: RecordRTC): Promise<Blob> {
  return new Promise((resolve, reject) => {
    recorder.stopRecording((url?: string) => {
      if (url) URL.revokeObjectURL(url)
      try {
        resolve(recorder.getBlob())
      } catch (error) {
        reject(error)
      }
    })
  })
}

async function transcribe(blob: Blob, token: string | null, signal: AbortSignal) {
  if (!token) throw new Error("Sign in again to transcribe your recording.")
  const body = new FormData()
  body.append("file", blob, "recording.wav")
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body,
    signal,
  })
  const result: TranscriptResponse = await response.json()
  if ("error" in result) {
    if (result.code === "FILE_TOO_LARGE") throw new Error("Try a shorter recording under 25 MB.")
    if (result.code === "AUTH_REQUIRED") throw new Error("Sign in again to transcribe your recording.")
    throw new Error("Couldn’t transcribe your recording. Try again in a moment.")
  }
  if (!response.ok || !result.text?.trim())
    throw new Error("No speech detected. Try speaking closer to the microphone.")
  return result.text.trim()
}

export function useSpeechStudy() {
  const save = useVoiceSave("/api/speech-study/save")
  const apiClient = useApiClient()
  const { getToken } = useAuth()
  const [phase, setPhase] = useState<Phase>("idle")
  const [transcription, setTranscription] = useState("")
  const [analysisResult, setAnalysisResult] = useState<string | null>(null)
  const [generatedImage, setGeneratedImage] = useState<string | null>(null)
  const [includeImage, setIncludeImage] = useState(true)
  const [recordingTime, setRecordingTime] = useState(0)
  const [levels, setLevels] = useState<number[]>([])
  const [audioUrl, setAudioUrl] = useState("")
  const [error, setError] = useState<string | null>(null)
  const recordingRef = useRef<Recording | null>(null)
  const clipRef = useRef<Clip | null>(null)
  const pendingRef = useRef<AbortController | null>(null)

  useEffect(
    () => () => {
      pendingRef.current?.abort()
      if (recordingRef.current) releaseRecording(recordingRef.current)
      if (clipRef.current) URL.revokeObjectURL(clipRef.current.url)
      recordingRef.current = null
      clipRef.current = null
    },
    [],
  )

  async function startRecording() {
    if (recordingRef.current || pendingRef.current || save.retrySave || save.saving) return
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      setError("Recording requires a secure connection and a browser with microphone support.")
      return
    }

    const request = new AbortController()
    pendingRef.current = request
    setPhase("opening")
    setError(null)
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    let recorder: RecordRTC | undefined
    try {
      const { default: Recorder } = await import("recordrtc")
      if (request.signal.aborted) return
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (request.signal.aborted) return

      context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Uint8Array(analyser.frequencyBinCount)
      recorder = new Recorder(stream, {
        type: "audio",
        mimeType: "audio/wav",
        recorderType: Recorder.StereoAudioRecorder,
        desiredSampRate: 16000,
        numberOfAudioChannels: 1,
        bufferSize: 4096,
        disableLogs: true,
      })
      recorder.startRecording()
      const startedAt = performance.now()
      const timer = setInterval(() => {
        setRecordingTime(Math.floor((performance.now() - startedAt) / 1000))
        analyser.getByteFrequencyData(samples)
        const average = samples.reduce((sum, sample) => sum + sample, 0) / samples.length
        setLevels((previous) => [...previous.slice(-31), Math.min(1, average / 100)])
      }, 90)
      recordingRef.current = { sessionId: crypto.randomUUID(), stream, context, recorder, timer, startedAt }
      save.reset()
      if (clipRef.current) URL.revokeObjectURL(clipRef.current.url)
      clipRef.current = null
      setAudioUrl("")
      setLevels([])
      setRecordingTime(0)
      setTranscription("")
      setAnalysisResult(null)
      setGeneratedImage(null)
      setPhase("recording")
    } catch (error) {
      if (request.signal.aborted) return
      setError(micError(error))
      setPhase(clipRef.current ? "done" : "idle")
    } finally {
      if (!recordingRef.current) {
        stream?.getTracks().forEach((track) => track.stop())
        void context?.close().catch(() => {})
        recorder?.destroy()
      }
      pendingRef.current = null
    }
  }

  async function reviewClip(clip: Clip, signal: AbortSignal) {
    const text = await transcribe(clip.blob, await getToken(), signal)
    if (signal.aborted) return
    setTranscription(text)
    setPhase("reviewing")

    const feedback = apiClient
      .post<{ success: boolean; analysis: string }>("/api/analyze-speech", { transcript: text }, { signal })
      .then((data) => (data.success ? data.analysis.trim() : ""))
      .catch(() => "")
      .then((analysis) => {
        if (!signal.aborted) setAnalysisResult(analysis)
        return analysis
      })
    const image = includeImage
      ? apiClient
          .post<GeneratedScene>("/api/generate-image", { text }, { signal })
          .catch(() => null)
          .then((scene) => {
            if (!signal.aborted) setGeneratedImage(scene?.imageUrl ?? "")
            return scene
          })
      : null
    const [analysis, scene] = await Promise.all([feedback, image])
    if (signal.aborted) return

    save.submit({
      session_id: clip.sessionId,
      transcription: text,
      analysis,
      image_url: scene?.imageUrl ?? "",
      recording_duration_seconds: clip.duration,
      model_used: scene?.model ?? "",
    })
  }

  async function stopRecording() {
    if (pendingRef.current || (!recordingRef.current && !clipRef.current)) return
    const request = new AbortController()
    pendingRef.current = request
    setError(null)
    setPhase("transcribing")
    try {
      const recording = recordingRef.current
      if (recording) {
        const duration = Math.floor((performance.now() - recording.startedAt) / 1000)
        clearInterval(recording.timer)
        setRecordingTime(duration)
        const blob = await encodeRecording(recording.recorder).finally(() => {
          if (recordingRef.current === recording) {
            recordingRef.current = null
            releaseRecording(recording)
          }
        })
        if (request.signal.aborted) return
        if (!blob || blob.size <= 44) throw new Error("Empty recording")
        const url = URL.createObjectURL(blob)
        clipRef.current = { sessionId: recording.sessionId, blob, url, duration }
        setAudioUrl(url)
      }
      if (clipRef.current) await reviewClip(clipRef.current, request.signal)
    } catch (error) {
      if (request.signal.aborted) return
      setError(
        !clipRef.current
          ? "Couldn’t capture audio. Please record again."
          : error instanceof Error && !(error instanceof TypeError || error instanceof SyntaxError)
            ? error.message
            : "Couldn’t transcribe your recording. Check your connection and try again.",
      )
    } finally {
      pendingRef.current = null
      if (!request.signal.aborted) setPhase(clipRef.current ? "done" : "idle")
    }
  }

  return {
    phase: save.saving ? "saving" : phase,
    saved: save.saved,
    retrySave: save.retrySave,
    transcription,
    analysisResult,
    generatedImage,
    includeImage,
    setIncludeImage,
    recordingTime,
    levels,
    audioUrl,
    error,
    startRecording,
    stopRecording,
  }
}
