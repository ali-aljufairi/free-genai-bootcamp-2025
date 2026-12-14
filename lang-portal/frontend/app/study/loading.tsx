export default function Loading() {
  return (
    <div role="status" className="mx-auto max-w-6xl space-y-6 py-3 motion-safe:animate-pulse">
      <span className="sr-only">Loading page…</span>
      <div className="h-9 w-52 max-w-full rounded-sm bg-muted" />
      <div className="h-1 w-full bg-border" />
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="h-36 rounded-sm bg-muted" />
        <div className="h-36 rounded-sm bg-muted" />
      </div>
    </div>
  )
}
