"use client"

import { useSearchParams } from "next/navigation"
import { useEffect } from "react"

type ParamChanges = Record<string, string | number | null | undefined>

export function positiveInteger(raw: string | null) {
  return raw && /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : undefined
}

export function updateLibraryParams(changes: ParamChanges, replace = false) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(changes)) {
    if (value == null || value === "") url.searchParams.delete(key)
    else url.searchParams.set(key, String(value))
  }
  url.hash = ""
  if (url.href === window.location.href) return
  if (replace) window.history.replaceState(null, "", url)
  else window.history.pushState(null, "", url)
}

export function changeFilters(changes: ParamChanges, replace = false) {
  updateLibraryParams({ ...changes, page: null }, replace)
}

export function changePage(page: number) {
  updateLibraryParams({ page: page === 1 ? null : page })
  const start = document.getElementById("library-results")
  start?.focus({ preventScroll: true })
  start?.scrollIntoView({ block: "start" })
}

export function useLibraryPage() {
  const params = useSearchParams()
  const page = positiveInteger(params.get("page")) ?? 1
  return { params, page }
}

export function useClampPage(page: number, totalPages?: number) {
  useEffect(() => {
    if (totalPages === undefined || page <= Math.max(1, totalPages)) return
    updateLibraryParams({ page: totalPages > 1 ? totalPages : null }, true)
  }, [page, totalPages])
}
