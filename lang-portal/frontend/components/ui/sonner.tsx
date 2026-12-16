"use client"

import type { CSSProperties } from "react"
import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"
import { CheckCircle2, XCircle, AlertCircle } from "lucide-react"

const iconClasses = "h-5 w-5"

const icons = {
  success: <CheckCircle2 className={`${iconClasses} text-success`} />,
  error: <XCircle className={`${iconClasses} text-destructive`} />,
  warning: <AlertCircle className={`${iconClasses} text-foreground`} />,
  info: <AlertCircle className={`${iconClasses} text-primary`} />,
}

const focus =
  "focus-visible:outline-2! focus-visible:outline-offset-2 focus-visible:outline-ring! focus-visible:shadow-none!"

export function Toaster() {
  const { resolvedTheme } = useTheme()
  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      mobileOffset={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }}
      closeButton
      icons={icons}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-border": "var(--border)",
          "--normal-text": "var(--popover-foreground)",
          "--border-radius": "var(--radius)",
          fontFamily: "inherit",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: `shadow-none! ${focus}`,
          description: "text-muted-foreground!",
          actionButton: `rounded-sm! bg-primary! text-primary-foreground! ${focus}`,
          cancelButton: `rounded-sm! bg-muted! text-foreground! ${focus}`,
          closeButton: `border-border! bg-popover! text-popover-foreground! hover:bg-muted! ${focus}`,
          error: "[--normal-border:var(--destructive)]",
          success: "[--normal-border:var(--success)]",
          warning: "[--normal-border:var(--gold)]",
          info: "[--normal-border:var(--primary)]",
        },
      }}
    />
  )
}
