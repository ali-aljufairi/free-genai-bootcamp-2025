"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Loader2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { useIsMobile } from "@/components/ui/use-mobile"
import { MobileSettingsPage } from "@/components/settings/mobile/mobile-settings-page"
import { settingsSections } from "@/components/settings/sections"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { cn } from "@/lib/utils"

export default function SettingsPage() {
  const isMobile = useIsMobile()
  const router = useRouter()
  const { rest } = useParams<{ rest?: string[] }>()
  const { isLoaded, hasActiveSubscription } = useSubscription()

  useEffect(() => {
    if (isLoaded && !hasActiveSubscription) router.replace("/pricing")
  }, [isLoaded, hasActiveSubscription, router])

  if (isMobile === undefined || !isLoaded || !hasActiveSubscription) {
    return (
      <div role="status" className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-sea" aria-hidden="true" />
        <span className="sr-only">Loading settings</span>
      </div>
    )
  }

  const selected = settingsSections.find(section => section.id === rest?.[0])
  const active = selected ?? settingsSections[0]
  const Content = active.component

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Settings</h1>
        <span lang="ja" className="text-base tracking-widest text-sea">設定</span>
      </header>
      <Card className="glass-card overflow-hidden rounded-2xl">
        {isMobile && !selected ? (
          <MobileSettingsPage />
        ) : (
          <div className="grid md:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]">
            {isMobile ? (
              <Link href="/settings" className="flex items-center gap-2 border-b px-5 py-4 text-sm font-medium text-sea">
                <ArrowLeft className="size-4" aria-hidden="true" /> All settings
              </Link>
            ) : (
              <nav aria-label="Settings" className="space-y-1 border-r bg-secondary/35 p-3 xl:p-4">
                {settingsSections.map(({ id, title, icon: Icon }) => (
                  <Link
                    key={id}
                    href={`/settings/${id}`}
                    aria-current={active.id === id ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg p-3 text-sm font-medium transition-colors",
                      active.id === id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" /> {title}
                  </Link>
                ))}
              </nav>
            )}
            <div className="@container min-w-0 p-5 lg:p-7 xl:p-9">
              <Content />
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
