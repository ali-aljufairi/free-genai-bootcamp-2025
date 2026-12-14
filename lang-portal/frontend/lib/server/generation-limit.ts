import "server-only"

export function generationLimit() {
  const active = new Set<string>()
  let recent: { userId: string; at: number }[] = []

  return (userId: string) => {
    const now = Date.now()
    recent = recent.filter((start) => start.at > now - 60_000)
    if (
      active.has(userId) ||
      active.size >= 4 ||
      recent.length >= 30 ||
      recent.filter((start) => start.userId === userId).length >= 6
    )
      return null
    active.add(userId)
    recent.push({ userId, at: now })
    return () => active.delete(userId)
  }
}
