"use client"

import { createContext, useContext, useState } from "react"

export const HideEnglish = createContext(false)

export function useTranslations() {
  const hidden = useContext(HideEnglish)
  const [choice, show] = useState<boolean>()
  return { visible: choice ?? !hidden, show }
}

export function Translation({ children }: { children: string | null | undefined }) {
  const hidden = useContext(HideEnglish)
  if (!children) return null
  if (!hidden) return children
  return <Reveal key={children} text={children} />
}

function Reveal({ text }: { text: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <span>
      {visible && <span lang="en">{text} </span>}
      <button
        type="button"
        className="min-h-11 text-sm font-medium underline underline-offset-4"
        aria-expanded={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? "Hide English" : "Show English"}
      </button>
    </span>
  )
}
