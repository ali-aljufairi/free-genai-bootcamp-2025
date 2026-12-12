"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BookOpen, GraduationCap, LayoutDashboard, ChevronLeft, ChevronRight, Users, FileText, Settings, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useSidebar } from "@/hooks/use-sidebar"
import { Wordmark } from "@/components/brand/seal"
import MobileBottomNav from "./mobile-bottom-nav"
import ThemeToggle from "./theme-toggle"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export default function Sidebar() {
  const pathname = usePathname()
  const { isExpanded, setIsExpanded } = useSidebar()

  // Hide mobile bottom nav on study session pages (they have their own)
  const isStudySessionActive = pathname?.startsWith("/study/") && pathname !== "/study"

  const routes = [
    {
      name: "Dashboard",
      path: "/dashboard",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      name: "Vocabulary",
      path: "/vocabulary",
      icon: <BookOpen className="h-4 w-4" />,
    },
    {
      name: "Study",
      path: "/study",
      icon: <GraduationCap className="h-4 w-4" />,
    },
    {
      name: "Grammar",
      path: "/grammar",
      icon: <FileText className="h-4 w-4" />,
    },
    {
      name: "SRS Review",
      path: "/srs-review",
      icon: <RotateCcw className="h-4 w-4" />,
    },
    {
      name: "Groups",
      path: "/groups",
      icon: <Users className="h-4 w-4" />,
    },
    {
      name: "Settings",
      path: "/settings",
      icon: <Settings className="h-4 w-4" />,
    },
  ]

  const toggleSidebar = () => {
    setIsExpanded(!isExpanded)
  }

  return (
    <>
      {/* Mobile bottom navigation - hidden on active study sessions */}
      {!isStudySessionActive && <MobileBottomNav />}

      <TooltipProvider>
        <aside
          className={cn(
            "hidden h-full shrink-0 flex-col border-r border-border bg-background transition-[width] duration-200 md:flex",
            !isExpanded ? "w-[var(--sidebar-width-collapsed)]" : "w-[var(--sidebar-width)]"
          )}
        >
          {/* Fixed header row: same height as the mobile top bar */}
          <div
            className={cn(
              "flex h-[var(--header-height)] shrink-0 items-center gap-2 border-b border-border px-3",
              !isExpanded ? "justify-center" : "justify-between"
            )}
          >
            <Link
              href="/"
              aria-label="Go to home"
              className="flex min-w-0 items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Wordmark compact={!isExpanded} />
            </Link>
            {isExpanded && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={toggleSidebar}
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
            )}
          </div>

          <nav className="min-h-0 flex-1 overflow-y-auto py-3" aria-label="Main">
            <ul className="space-y-0.5 px-2">
              {routes.map((route) => {
                const isActive = pathname === route.path
                const itemClass = cn(
                  "relative flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition-colors",
                  !isExpanded && "justify-center px-0",
                  isActive
                    ? "font-semibold text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:bg-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )

                return (
                  <li key={route.path}>
                    {!isExpanded ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Link
                            href={route.path}
                            aria-label={route.name}
                            aria-current={isActive ? "page" : undefined}
                            className={itemClass}
                          >
                            {route.icon}
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="z-[9999]">
                          <p>{route.name}</p>
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      <Link
                        href={route.path}
                        aria-current={isActive ? "page" : undefined}
                        className={itemClass}
                      >
                        {route.icon}
                        {route.name}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          </nav>

          <div
            className={cn(
              "flex shrink-0 items-center gap-2 border-t border-border p-3",
              !isExpanded ? "flex-col justify-center" : "justify-start"
            )}
          >
            {!isExpanded ? (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      onClick={toggleSidebar}
                      aria-label="Expand sidebar"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="z-[9999]">
                    <p>Expand sidebar</p>
                  </TooltipContent>
                </Tooltip>
                <ThemeToggle />
              </>
            ) : (
              <>
                <Link href="/" className="mr-auto text-sm text-muted-foreground hover:text-foreground">
                  Back to Home
                </Link>
                <ThemeToggle />
              </>
            )}
          </div>
        </aside>
      </TooltipProvider>
    </>
  )
}
