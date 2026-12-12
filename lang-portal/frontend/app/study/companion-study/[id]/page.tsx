"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CompanionStudy } from "@/components/study/companion-study"
import { useRouter } from "next/navigation"
import { navigateWithTransition } from "@/lib/view-transitions"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Crown, ArrowLeft } from "lucide-react"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { subscriptionApi } from "@/services/api"
import { useAuth } from "@clerk/nextjs"

interface PageParams {
    id: string;
}

interface UsageData {
    session_count: number;
    month_year: string;
    plan: string;
    limit: number;
    remaining: number;
}

export default function CompanionStudySessionPage({
    params
}: {
    params: Promise<PageParams>
}) {
    const { id } = React.use(params)
    const router = useRouter()
    const { has } = useAuth()
    const [usageData, setUsageData] = useState<UsageData | null>(null)
    const [loading, setLoading] = useState(true)
    const [hasAccess, setHasAccess] = useState(false)
    const [checkingAccess, setCheckingAccess] = useState(true)
    const { isPro, isBasic } = useSubscription()

    useEffect(() => {
        // Check subscription access - first try Clerk, then backend as fallback
        const checkAccess = async () => {
            const clerkHasBasic = has?.({ plan: 'basic' }) ?? false
            const clerkHasPro = has?.({ plan: 'pro' }) ?? false

            if (clerkHasBasic || clerkHasPro) {
                setHasAccess(true)
                setCheckingAccess(false)
            } else {
                // Check backend subscription service as fallback for Basic plan trials
                try {
                    const data = await subscriptionApi.getUsageCount()
                    const hasBackendAccess = data.plan === 'basic' || data.plan === 'pro'
                    setHasAccess(hasBackendAccess)
                    setUsageData(data)
                } catch (err) {
                    console.error('Failed to check subscription:', err)
                    setHasAccess(false)
                } finally {
                    setCheckingAccess(false)
                    setLoading(false)
                }
                return
            }

            // Fetch usage data
            try {
                const data = await subscriptionApi.getUsageCount()
                setUsageData(data)
            } catch (err) {
                console.error('Failed to fetch usage:', err)
            } finally {
                setLoading(false)
            }
        }

        checkAccess()
    }, [has])

    const handleComplete = useCallback(async () => {
        await navigateWithTransition(router, "/study", {
            transitionName: 'page',
        })
    }, [router])

    const handleBack = handleComplete

    // Check if user has reached their limit (Basic plan only)
    const hasReachedLimit = isBasic && usageData && usageData.remaining <= 0

    const usageInline = useMemo(() => {
        if (!usageData || isPro) return null

        const { session_count, limit, remaining } = usageData

        return (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-medium tabular-nums text-foreground">
                    {session_count}/{limit}
                </span>
                <span className={remaining <= 0 ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground"}>
                    {remaining <= 0 ? "Limit reached" : `${remaining} left`}
                </span>
                {remaining > 0 && remaining <= 3 && (
                    <Link href="/pricing" className="text-primary underline-offset-4 hover:underline">
                        Upgrade
                    </Link>
                )}
            </div>
        )
    }, [usageData, isPro])

    // Show loading state
    if (checkingAccess) {
        return (
            <div className="flex min-h-[400px] items-center justify-center">
                <div className="h-4 w-32 animate-pulse rounded-sm bg-muted" />
            </div>
        )
    }

    // Show subscription required if no access
    if (!hasAccess) {
        return (
            <div className="mx-auto mt-8 w-full max-w-lg">
                <Card className="overflow-hidden">
                    <div className="border-b px-5 py-4 sm:px-6">
                        <h2 className="text-base font-semibold tracking-tight">Subscription required</h2>
                    </div>
                    <div className="px-5 py-4 sm:px-6">
                        <p className="text-sm text-muted-foreground">
                            Companion Study is available on Basic and Pro plans. Subscribe now to unlock this feature.
                        </p>
                    </div>
                    <div className="flex justify-end border-t px-5 py-4 sm:px-6">
                        <Button onClick={() => router.push('/pricing')}>
                            <Crown className="h-4 w-4" />
                            View plans & subscribe
                        </Button>
                    </div>
                </Card>
            </div>
        )
    }

    return (
        <div className="space-y-5">
            <div className="flex items-center gap-2 border-b pb-3">
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleBack}
                    aria-label="Back to study"
                    className="h-8 w-8"
                >
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <h1 className="text-lg font-semibold tracking-tight">Companion Study Session</h1>
            </div>

            {hasReachedLimit ? (
                <Card className="overflow-hidden">
                    <div className="border-b px-5 py-4 sm:px-6">
                        <h2 className="text-base font-semibold tracking-tight">Upgrade required</h2>
                    </div>
                    <div className="px-5 py-4 sm:px-6">
                        <p className="text-sm text-muted-foreground">
                            You&apos;ve reached your monthly limit. Upgrade to Pro for unlimited companion study sessions.
                        </p>
                    </div>
                    <div className="flex justify-end border-t px-5 py-4 sm:px-6">
                        <Button onClick={() => router.push('/pricing')}>
                            <Crown className="h-4 w-4" />
                            Upgrade to Pro
                        </Button>
                    </div>
                </Card>
            ) : (
                <CompanionStudy sessionId={id} onComplete={handleComplete} usageInline={usageInline} />
            )}
        </div>
    )
}
