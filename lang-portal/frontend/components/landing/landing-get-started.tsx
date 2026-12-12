"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface LandingGetStartedProps {
  label: string
  withArrow?: boolean
  className?: string
}

// Signed-in users go straight to study; everyone else starts sign-up.
export function LandingGetStarted({ label, withArrow = false, className }: LandingGetStartedProps) {
  const router = useRouter()
  const { isSignedIn } = useUser()

  if (isSignedIn) {
    return (
      <Button size="lg" className={cn("group", className)} onClick={() => router.push("/study")}>
        {label}
        {withArrow && <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />}
      </Button>
    )
  }

  return (
    <Button asChild size="lg" className={cn("group", className)}>
      <Link href="/sign-up">
        {label}
        {withArrow && <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />}
      </Link>
    </Button>
  )
}
