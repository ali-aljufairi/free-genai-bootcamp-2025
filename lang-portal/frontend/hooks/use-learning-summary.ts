"use client"

import * as z from "zod"
import { useStudyPreference } from "@/stores/study-preferences"

const toggle = z.boolean()
export function useShareLearning() {
  return useStudyPreference("share-learning-summary", toggle, false)
}
