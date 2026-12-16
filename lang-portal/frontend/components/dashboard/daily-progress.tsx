"use client"

import { useState } from "react"
import { useAuth, useClerk } from "@clerk/nextjs"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useApiClient } from "@/hooks/useApiClient"
import { dashboardKey } from "@/lib/learner-start"
import { ApiError } from "@/lib/api-client"

type Progress = { day: string; recorded: number; count: number }

export function DailyProgress({ day, recorded, count }: Progress) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState("")
  const { userId } = useAuth()
  const clerk = useClerk()
  const client = useApiClient()
  const cache = useQueryClient()
  const refresh = () => cache.invalidateQueries({ queryKey: dashboardKey(userId, "quick-stats") })
  const save = useMutation({
    mutationFn: async () => {
      if (!userId || clerk.user?.id !== userId) throw new Error("Sign in again to continue.")
      await client.put<void>("/api/langportal/dashboard/daily-progress", {
        day,
        recorded,
        count: Number(draft),
      })
    },
    onSuccess: async () => {
      await refresh()
      setOpen(false)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void refresh()
    },
  })
  return (
    <Dialog
      open={open}
      onOpenChange={(show) => {
        if (save.isPending) return
        if (show) {
          setDraft(String(count))
          save.reset()
        }
        setOpen(show)
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4"
        >
          Adjust today’s count
        </button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[90dvh] w-[min(28rem,92vw)] overflow-y-auto rounded-none sm:rounded-none"
        overlayClassName="bg-black/35"
      >
        <DialogTitle className="pr-8 text-2xl">Adjust today’s count</DialogTitle>
        <DialogDescription>
          Sorami recorded {recorded} {recorded === 1 ? "review" : "reviews"} today. This change applies only
          to today’s goal. New reviews still count, and your grades and streak stay the same.
        </DialogDescription>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!save.isPending) save.mutate()
          }}
        >
          <label className="grid gap-2 font-medium">
            Reviews today
            <input
              className="h-11 w-full rounded-sm border border-input bg-background px-3"
              type="number"
              required
              min={0}
              max={99999}
              step={1}
              inputMode="numeric"
              value={draft}
              disabled={save.isPending}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          {save.isError && (
            <p role="alert">
              {save.error instanceof ApiError && save.error.status === 409
                ? "Your reviews changed. Close this window and check today’s count."
                : "Couldn’t save the count. Please try again."}
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => setDraft(String(recorded))}
            >
              Use recorded count
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save count"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
