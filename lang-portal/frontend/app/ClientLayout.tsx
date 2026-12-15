"use client"

import { useCallback, useEffect, useLayoutEffect, useState, useRef, Suspense, type ReactNode } from "react"
import { useAuth } from "@clerk/nextjs"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { LearnerMochi, MochiProvider } from "@/components/coach/mochi-rewards"
import { ErrorBoundary } from "@/components/common/error-boundary"
import TourGuide from "@/components/common/tour-guide"
import Navbar from "@/components/layout/navbar"
import { MobileDock, StudyNavigation, useStudyNavigation } from "@/components/layout/study-navigation"
import Footer from "@/components/layout/footer"
import { CoachPanel } from "@/components/coach/coach-panel"
import { CoachLessonProvider } from "@/components/coach/lesson-context"
import { ThemeProvider } from "@/components/providers/theme-provider"
import { PageTiming } from "@/components/providers/page-timing"
import PostHogUserIdentity from "@/components/providers/posthog-user-identity"
import { Toaster } from "@/components/ui/sonner"
import { useRecordStudyVisit } from "@/stores/study-shortcuts"
import { HideEnglish } from "@/components/study/translation"
import { FuriganaProvider } from "@/components/study/furigana"
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import { seedDashboard, type DashboardStart } from "@/lib/dashboard-start"
import styles from "@/components/layout/shell.module.css"

const marketing = ["/", "/pricing", "/business-info", "/terms", "/privacy"]
const authRoutes = ["/sign-up", "/sign-in", "/sso-callback"]

function Content({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { isSignedIn } = useAuth()
  const settings = useUserSettings()
  const shortcuts = useKeyboardShortcuts()
  useRecordStudyVisit()
  const scroll = useRef<HTMLElement>(null)
  const coachToggle = useRef<HTMLButtonElement>(null)
  const [coachOpen, setCoachOpen] = useState(false)
  const [wardrobe, setWardrobe] = useState(false)
  const customize = useCallback(() => {
    setCommands(false)
    setWardrobe(true)
    setCoachOpen(true)
  }, [])
  const focusLauncher = useRef(false)
  const navigation = useStudyNavigation()
  const [commands, setCommands] = useState(false)
  const positions = useRef(new Map<string, number>())
  const pop = useRef(false)
  const isAccount = authRoutes.some((route) => pathname === route || pathname.startsWith(route + "/"))
  const isPublic = marketing.includes(pathname) || pathname === "/learn" || pathname.startsWith("/learn/")
  const padded = !isPublic && !isAccount && pathname !== "/onboarding"
  const member = Boolean(isSignedIn && !isAccount)
  const showCoach = member && coachOpen
  const showSide = member && !navigation.mobile

  useLayoutEffect(() => {
    if (focusLauncher.current && !showCoach) {
      focusLauncher.current = false
      coachToggle.current?.focus({ preventScroll: true })
    }
  }, [showCoach])

  const closeCoach = () => {
    focusLauncher.current = true
    setCoachOpen(false)
    setWardrobe(false)
  }

  const toggleCoach = () => {
    setCommands(false)
    if (coachOpen) closeCoach()
    else setCoachOpen(true)
  }

  const showDestination = useCallback(() => {
    setCommands(false)
    if (window.matchMedia("(max-width: 1099px)").matches) setCoachOpen(false)
  }, [])

  useEffect(() => {
    const onPop = () => {
      pop.current = true
      showDestination()
    }
    window.addEventListener("popstate", onPop, true)
    return () => window.removeEventListener("popstate", onPop, true)
  }, [showDestination])

  useLayoutEffect(() => {
    const element = scroll.current
    if (!element) return
    const previous = positions.current
    const target = pop.current ? (previous.get(pathname) ?? 0) : 0
    pop.current = false
    let observer: ResizeObserver | undefined
    let lastPosition = 0
    const stop = () => {
      observer?.disconnect()
      observer = undefined
    }
    const restore = () => {
      element.scrollTop = target
      lastPosition = element.scrollTop
      if (Math.abs(lastPosition - target) < 1) stop()
    }
    const save = () => {
      if (observer && element.scrollTop === lastPosition) return
      stop()
      previous.set(pathname, element.scrollTop)
    }
    if (target && element.firstElementChild) {
      observer = new ResizeObserver(restore)
      observer.observe(element.firstElementChild)
    }
    restore()
    const timeout = observer && window.setTimeout(stop, 3000)
    element.addEventListener("scroll", save, { passive: true })
    return () => {
      stop()
      window.clearTimeout(timeout)
      element.removeEventListener("scroll", save)
    }
  }, [pathname])

  return (
    <MochiProvider customize={customize}>
      <div
        className={isAccount ? styles.account : styles.shell}
        data-side={showSide ? (navigation.expanded ? "wide" : "rail") : undefined}
      >
        {!isAccount && (
          <>
            <a href="#content" className={styles.skip} onClick={showDestination}>
              Skip to content
            </a>
            {showSide && (
              <StudyNavigation
                rail={!navigation.expanded}
                onNavigate={showDestination}
                onToggle={() => {
                  setCommands(false)
                  navigation.toggle()
                }}
              />
            )}
            <Navbar
              coachOpen={coachOpen}
              onNavigate={showDestination}
              expanded={navigation.expanded}
              mobile={navigation.mobile}
              commandsOpen={commands}
              onCommandsChange={setCommands}
              onSidebarToggle={navigation.toggle}
              onCoachToggle={toggleCoach}
            />
            <Suspense fallback={null}>
              <TourGuide />
            </Suspense>
          </>
        )}
        <div className={styles.workspace} data-coach={showCoach || undefined}>
          <main ref={scroll} tabIndex={-1} id="content" data-scroll-area className={styles.scroll}>
            <div className={padded ? styles.content : undefined}>
              <HideEnglish.Provider
                value={!!isSignedIn && (settings.data?.hide_english ?? settings.isPending)}
              >
                <FuriganaProvider level={settings.data?.current_jlpt_level}>
                  <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
                </FuriganaProvider>
              </HideEnglish.Provider>
            </div>
            {isPublic && <Footer />}
          </main>
          {member && (
            <CoachPanel
              wardrobe={wardrobe}
              backToChat={() => setWardrobe(false)}
              open={coachOpen}
              onClose={closeCoach}
              onNavigate={showDestination}
              navigation={navigation.mobile ? "dock" : navigation.expanded ? "sidebar" : "rail"}
            />
          )}
        </div>
        {!isAccount && (navigation.mobile || member) && (
          <div className={styles.launchpad}>
            {navigation.mobile && <MobileDock member={member} onNavigate={showDestination} />}
            {member && (
              <button
                ref={coachToggle}
                type="button"
                className={styles.mochi}
                data-open={showCoach || undefined}
                aria-hidden={showCoach || undefined}
                tabIndex={showCoach ? -1 : 0}
                aria-label="Ask Mochi"
                aria-controls="coach"
                aria-expanded={showCoach}
                aria-keyshortcuts="Meta+Shift+M Control+Shift+M"
                onClick={toggleCoach}
              >
                <span aria-hidden="true">
                  Ask Mochi <kbd>{shortcuts.mochi}</kbd>
                </span>
                <LearnerMochi pose="hello" width={92} height={82} />
                <svg aria-hidden="true" className={styles.bubble} viewBox="0 0 36 34">
                  <path d="M5 24C2 22 1 19 1 15 1 7 8 1 18 1s17 6 17 14-7 14-17 14a22 22 0 0 1-6-1L4 33Z" />
                  <circle cx="11" cy="15" r="2" />
                  <circle cx="18" cy="15" r="2" />
                  <circle cx="25" cy="15" r="2" />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>
    </MochiProvider>
  )
}

type LayoutProps = { children: ReactNode; nonce?: string; dashboard?: DashboardStart }

export default function ClientLayout({ children, nonce, dashboard }: LayoutProps) {
  const { userId, isLoaded } = useAuth()
  const [initial, setInitial] = useState(dashboard)
  useEffect(() => {
    if (isLoaded && initial) setInitial(undefined)
  }, [isLoaded, initial])
  return (
    <>
      <PostHogUserIdentity />
      <AccountLayout
        key={userId ?? "visitor"}
        nonce={nonce}
        dashboard={initial?.owner === userId ? initial : undefined}
      >
        {children}
      </AccountLayout>
    </>
  )
}

function AccountLayout({ children, nonce, dashboard }: LayoutProps) {
  const { userId } = useAuth()
  const [client] = useState(() => {
    const queries = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          retry: (failures, error) =>
            failures < 1 && ![400, 401, 403, 404, 409].includes((error as { status?: number }).status ?? 0),
        },
        mutations: { retry: false },
      },
    })
    if (dashboard && userId) seedDashboard(queries, userId, dashboard)
    return queries
  })
  useEffect(() => {
    if (nonce) (window as Window & { __cspNonce?: string }).__cspNonce = nonce
  }, [nonce])
  return (
    <QueryClientProvider client={client}>
      <PageTiming dashboard={dashboard} />
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        enableSystem
        nonce={nonce}
        disableTransitionOnChange
      >
        <CoachLessonProvider>
          <Content>{children}</Content>
        </CoachLessonProvider>
        <Toaster />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
