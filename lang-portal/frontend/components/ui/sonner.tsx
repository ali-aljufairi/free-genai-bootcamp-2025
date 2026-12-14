"use client"

import { Toaster as Sonner } from "sonner"
import { CheckCircle2, XCircle, AlertCircle } from "lucide-react"

type ToasterProps = React.ComponentProps<typeof Sonner>

const iconClasses = "h-5 w-5"

const icons = {
  success: <CheckCircle2 className={`${iconClasses} text-success`} />,
  error: <XCircle className={`${iconClasses} text-destructive`} />,
  warning: <AlertCircle className={`${iconClasses} text-foreground`} />,
  info: <AlertCircle className={`${iconClasses} text-primary`} />,
}

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="system"
      className="toaster group"
      position="bottom-right"
      mobileOffset={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }}
      closeButton
      icons={icons}
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:rounded-sm group-[.toaster]:shadow-none",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          error: "group-[.toaster]:border-destructive/30",
          success: "group-[.toaster]:border-success/30",
          warning: "group-[.toaster]:border-foreground/30",
          info: "group-[.toaster]:border-primary/30",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
