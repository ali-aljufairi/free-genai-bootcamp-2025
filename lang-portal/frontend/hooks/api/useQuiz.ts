"use client"

import { useMutation } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"

interface QuizQuestion {
  grammar_point: string
  question: string
  choices: {
    text: string
    is_correct: boolean
  }[]
  explanation: string
}

interface Quiz {
  level: string
  questions: QuizQuestion[]
}

interface QuizResponse {
  level: string
  num_questions: number
  quiz: Quiz
}

interface GenerateQuizParams {
  level: number
  num_questions: number
}

export function useGenerateQuiz() {
  const apiClient = useApiClient()

  return useMutation({
    retry: false,
    mutationFn: async (params: GenerateQuizParams): Promise<QuizResponse> => {
      return apiClient.post<QuizResponse>("/api/quiz-gen/quiz/generate", params, {
        headers: {
          Accept: "application/json",
        },
      })
    },
  })
}
