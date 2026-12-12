"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { BookOpen, GraduationCap, LayoutDashboard, Settings, MoreHorizontal, FileText, Users, RotateCcw } from "lucide-react"
import { cn } from "@/lib/utils"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"

export default function MobileBottomNav() {
    const pathname = usePathname()
    const router = useRouter()

    // Primary navigation items
    const primaryRoutes = [
        {
            name: "Dashboard",
            path: "/dashboard",
            icon: LayoutDashboard,
        },
        {
            name: "Vocabulary",
            path: "/vocabulary",
            icon: BookOpen,
        },
        {
            name: "Study",
            path: "/study",
            icon: GraduationCap,
        },
        {
            name: "Settings",
            path: "/settings",
            icon: Settings,
        },
    ]

    // Extra navigation items (in dropdown)
    const extraRoutes = [
        {
            name: "SRS Review",
            path: "/srs-review",
            icon: RotateCcw,
        },
        {
            name: "Grammar",
            path: "/grammar",
            icon: FileText,
        },
        {
            name: "Groups",
            path: "/groups",
            icon: Users,
        },
    ]

    const isMoreActive = pathname === "/grammar" || pathname === "/groups" || pathname === "/srs-review"

    const handleNavigation = (path: string) => {
        router.push(path)
    }

    return (
        <nav
            className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background md:hidden"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            aria-label="Primary"
        >
            <div className="flex h-16 items-stretch justify-center px-1 sm:px-2">
                {primaryRoutes.map((route) => {
                    const Icon = route.icon
                    const isActive = pathname === route.path

                    return (
                        <Link
                            key={route.path}
                            href={route.path}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                                "relative flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors",
                                isActive
                                    ? "font-semibold text-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {isActive && (
                                <span aria-hidden className="absolute inset-x-3 top-0 h-0.5 bg-primary" />
                            )}
                            <Icon className="h-5 w-5 shrink-0" />
                            <span className="text-[11px] leading-tight">{route.name}</span>
                        </Link>
                    )
                })}

                {/* More options dropdown */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            className={cn(
                                "relative h-auto flex-1 flex-col gap-0.5 rounded-none p-0 hover:bg-transparent",
                                isMoreActive
                                    ? "font-semibold text-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {isMoreActive && (
                                <span aria-hidden className="absolute inset-x-3 top-0 h-0.5 bg-primary" />
                            )}
                            <MoreHorizontal className="h-5 w-5 shrink-0" />
                            <span className="text-[11px] leading-tight">More</span>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="end" className="mb-2 min-w-40">
                        {extraRoutes.map((route) => {
                            const Icon = route.icon
                            const isActive = pathname === route.path

                            return (
                                <DropdownMenuItem
                                    key={route.path}
                                    onClick={() => handleNavigation(route.path)}
                                    className={cn(
                                        "flex cursor-pointer items-center gap-2",
                                        isActive && "font-semibold text-foreground"
                                    )}
                                >
                                    <Icon className="h-4 w-4" />
                                    <span>{route.name}</span>
                                </DropdownMenuItem>
                            )
                        })}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </nav>
    )
}
