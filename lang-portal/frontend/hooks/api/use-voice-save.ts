"use client"

import { useMutation } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"

type VoiceSessions = {
  "/api/speech-study/save": {
    transcription: string
    analysis: string
    image_url: string
    recording_duration_seconds: number
    model_used: string
  }
  "/api/companion-study/save": {
    assistant_id: string
    user_transcript: string
    assistant_transcript: string
    duration_seconds: number
    started_at: string
    ended_at: string
  }
}

export function useVoiceSave<Path extends keyof VoiceSessions>(path: Path, onSuccess?: () => void) {
  const api = useApiClient()
  const save = useMutation({
    retry: false,
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (body: VoiceSessions[Path] & { session_id: string }) => {
      const result = await api.post<{ success: boolean; session_id: string }>(path, body)
      if (result?.success !== true || result.session_id !== body.session_id) {
        throw new Error("Missing voice session confirmation")
      }
    },
  })

  return {
    submit: (body: VoiceSessions[Path] & { session_id: string }) => save.mutate(body, { onSuccess }),
    retrySave: save.isError ? () => save.mutate(save.variables, { onSuccess }) : undefined,
    saving: save.isPending,
    saved: save.isSuccess,
    reset: save.reset,
  }
}
