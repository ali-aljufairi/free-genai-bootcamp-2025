export function newStudySessionPath(type: string) {
  const prefix = type === "companion-study" ? "companion" : type
  return `/study/${type}/${prefix}-${crypto.randomUUID()}`
}
