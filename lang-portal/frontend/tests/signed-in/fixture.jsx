import { Suspense, useMemo } from "react"
import { createRoot } from "react-dom/client"
import { usePathname, useSearchParams } from "next/navigation"
import ClientLayout from "@/app/ClientLayout"
import { currentPage } from "@/lib/page-performance"
import Home from "@/app/page"
import Lessons from "@/app/learn/page"
import Lesson from "@/app/learn/[course]/page"
import { lessons } from "@/lib/intro-lessons"
import { AuthPage } from "@/components/auth/auth-page"
import Onboarding from "@/components/learn/onboarding"
import Pricing from "@/app/pricing/page"
import LearningHistory from "@/app/dashboard/learning/page"
import Dashboard from "@/app/dashboard/page"
import Study from "@/app/study/page"
import Clips from "@/app/study/clips/page"
import ChatPage from "@/app/study/chat/[id]/page"
import CompanionStudySessionPage from "@/app/study/companion-study/[id]/page"
import StudySession from "@/app/study/[type]/[id]/page"
import Review from "@/app/srs-review/page"
import Grammar from "@/app/srs-review/grammar/page"
import Reading from "@/app/srs-review/reading/page"
import Words from "@/app/srs-review/vocabulary/page"
import Kanji from "@/app/srs-review/kanji/page"
import KanjiPractice from "@/app/study/kanji/page"
import WordsPractice from "@/app/study/words/page"
import Courses from "@/app/study/courses/page"
import Flashcards from "@/app/study/flashcards/page"
import Vocabulary from "@/app/vocabulary/page"
import Groups from "@/app/groups/page"
import GrammarLibrary from "@/app/grammar/page"
import GrammarPoint from "@/app/grammar/[id]/page"
import { SettingsPage } from "@/components/settings/settings-page"

const pages = {
  "/learn": Lessons,
  "/pricing": Pricing,
  "/sign-up": () => <AuthPage mode="sign-up" />,
  "/sign-in": () => <AuthPage mode="sign-in" />,
  "/onboarding": function Goal() {
    const params = useSearchParams()
    return <Onboarding course={params.get("course")} completed={params.get("completed") === "1"} />
  },
  "/dashboard": Dashboard,
  "/dashboard/learning": LearningHistory,
  "/study": Study,
  "/study/clips": Clips,
  "/srs-review": Review,
  "/srs-review/grammar": Grammar,
  "/srs-review/reading": Reading,
  "/srs-review/vocabulary": Words,
  "/srs-review/kanji": Kanji,
  "/study/words": WordsPractice,
  "/study/kanji": KanjiPractice,
  "/study/courses": Courses,
  "/study/flashcards": Flashcards,
  "/groups": Groups,
  "/grammar": GrammarLibrary,
  "/vocabulary": Vocabulary,
  "/settings": SettingsPage,
}
const startup = window.scenario.dashboardStart
if (window.scenario.streamPlan) {
  const { promise, resolve, reject } = Promise.withResolvers()
  startup.pendingPlan = promise
  if (window.scenario.streamPlan === "resolved") resolve({ plan: "pro" })
  window.finishPlan = resolve
  window.interruptPlan = () => reject(Error("Interrupted plan stream"))
}
function Fixture() {
  const path = usePathname()
  const params = useMemo(() => {
    const match = /^\/study\/(quiz|chat|agent|companion-study)\/([^/]+)$/.exec(path)
    return match && Promise.resolve({ type: match[1], id: decodeURIComponent(match[2]) })
  }, [path])
  if (params)
    return (
      <ClientLayout startup={startup} voiceAvailable={window.scenario.voiceAvailable}>
        <Suspense>
          {path.startsWith("/study/chat/") ? (
            <ChatPage params={params} />
          ) : path.startsWith("/study/companion-study/") ? (
            <CompanionStudySessionPage params={params} />
          ) : (
            <StudySession params={params} />
          )}
        </Suspense>
      </ClientLayout>
    )
  if (path.startsWith("/settings/"))
    return (
      <ClientLayout startup={startup} voiceAvailable={window.scenario.voiceAvailable}>
        <SettingsPage section={path.split("/")[2]} />
      </ClientLayout>
    )
  const Page = /^\/grammar\/[^/]+$/.test(path) ? GrammarPoint : pages[path]
  return (
    <ClientLayout startup={startup} voiceAvailable={window.scenario.voiceAvailable}>
      {Page ? <Page /> : <h1>Destination reached</h1>}
    </ClientLayout>
  )
}

async function start() {
  if (window.scenario.recordTimings) currentPage.start(location.pathname, 0, "pageload")
  const home = await Home()
  pages["/"] = () => home
  for (const { slug } of lessons) {
    const lesson = await Lesson({ params: Promise.resolve({ course: slug }) })
    pages["/learn/" + slug] = () => lesson
  }
  createRoot(document.getElementById("root")).render(<Fixture />)
}
void start()
