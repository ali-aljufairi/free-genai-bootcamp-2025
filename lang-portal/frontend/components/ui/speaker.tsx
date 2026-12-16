export function Speaker({ muted = false, size = 22 }: { muted?: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path
        d="M2 9a1 1 0 0 1 1-1h3l5-4a.9.9 0 0 1 1.5.7v14.6a.9.9 0 0 1-1.5.7l-5-4H3a1 1 0 0 1-1-1Z"
        fill={muted ? "none" : "var(--speaker-fill, var(--sun))"}
      />
      {muted ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M16 9q2 3 0 6m3-10q6 7 0 14" />}
    </svg>
  )
}
