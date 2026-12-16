import { createElement, lazy, Suspense, useMemo, useSyncExternalStore } from "react"

const { plan, userId = "mock-learner" } = window.scenario
const user =
  plan === "visitor"
    ? null
    : {
        id: userId,
        firstName: "Aki",
        fullName: "Aki",
        publicMetadata: {},
        externalAccounts: [],
        primaryEmailAddressId: "fixture",
        emailAddresses: [{ id: "fixture", emailAddress: "aki@example.invalid" }],
      }
let account = {
  user,
  isSignedIn: !!user,
  loaded: true,
  isLoaded: true,
  userId: user?.id,
  sessionId: user ? "session-" + user.id : null,
  getToken: async () => null,
  has: (request) => plan === request.plan,
}
window.selectFixtureAccount = (id) => {
  window.scenario.userId = id
  account = { ...account, sessionId: "session-" + id, userId: id, user: { ...user, id } }
  dispatchEvent(new Event("fixture-account"))
}
function subscribeAccount(change) {
  addEventListener("fixture-account", change)
  return () => removeEventListener("fixture-account", change)
}
export const useUser = () => useSyncExternalStore(subscribeAccount, () => account)
export const useAuth = useUser
export const useClerk = useUser
export function useSession() {
  const { user, isLoaded } = useUser()
  if (window.scenario.delaySession) return { isLoaded: false, session: undefined }
  return { isLoaded, session: user && { id: "session-" + user.id, user, getToken: async () => null } }
}
export const useSubscription = () => ({ data: null, isLoading: false })
export const UserButton = () => (
  <button type="button" aria-label="Account menu" style={{ width: 32 }}>
    A
  </button>
)
export const SubscriptionDetailsButton = ({ children }) => children
export const CheckoutButton = SubscriptionDetailsButton
export const usePlans = () => ({ data: window.scenario.offers ?? [], isLoading: false })
export const ClerkLoaded = ({ children }) => children
export const ClerkFailed = () => null
export const ClerkLoading = () => null
export const AuthenticateWithRedirectCallback = () => null
export function SignUp({ forceRedirectUrl, fallbackRedirectUrl }) {
  const path = forceRedirectUrl ?? fallbackRedirectUrl
  return (
    <button onClick={() => location.assign(path)} data-return={path}>
      Complete fixture sign-up
    </button>
  )
}
export const SignIn = () => null
export const headers = async () => new Headers()
export const notFound = () => {
  throw Error("Unknown fixture lesson")
}
export const captureException = (error) => console.error(error)
export const addBreadcrumb = () => {}
export const metrics = {
  distribution(name, value, options) {
    if (window.scenario.recordTimings) (window.timings ??= []).push({ name, value, ...options })
  },
}
export const captureMessage = (message) => console.error(message)

for (const method of ["pushState", "replaceState"]) {
  const original = history[method].bind(history)
  history[method] = (...args) => {
    original(...args)
    dispatchEvent(new Event("fixture-navigation"))
  }
}
addEventListener("popstate", () => setTimeout(() => dispatchEvent(new Event("fixture-navigation")), 0))
function subscribe(change) {
  addEventListener("fixture-navigation", change)
  return () => removeEventListener("fixture-navigation", change)
}
export function useSearchParams() {
  const search = useSyncExternalStore(subscribe, () => location.search)
  return useMemo(() => new URLSearchParams(search), [search])
}
export const usePathname = () => useSyncExternalStore(subscribe, () => location.pathname)
export const useParams = () => ({ id: usePathname().split("/")[2] })
const router = {
  prefetch: (path) => {
    ;(window.warmedStudyRoutes ??= []).push(path)
  },
  push: (path) => history.pushState(null, "", path),
  replace: (path) => history.replaceState(null, "", path),
}
export const useRouter = () => router
export const redirect = router.replace
export default function Placeholder() {
  return null
}
export function dynamic(load, options) {
  const View = lazy(async () => {
    const view = await load()
    return { default: view.default ?? view }
  })
  const Loading = options?.loading ?? Placeholder
  return function DynamicView(props) {
    return (
      <Suspense fallback={<Loading />}>
        <View {...props} />
      </Suspense>
    )
  }
}
export function Image({ priority, alt, ...props }) {
  return createElement("img", { ...props, alt, loading: priority ? "eager" : props.loading })
}
export function Link({ href, replace, onClick, onNavigate, prefetch: _prefetch, ...props }) {
  return (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented || !href.startsWith("/") || event.metaKey || event.ctrlKey) return
        event.preventDefault()
        onNavigate?.()
        if (replace) router.replace(href)
        else router.push(href)
      }}
    />
  )
}
