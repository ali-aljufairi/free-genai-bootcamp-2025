import { AuthPage } from "@/components/auth/auth-page"

export const metadata = {
  title: "Completing sign-in",
  alternates: { canonical: null },
  robots: { index: false, follow: false },
}

export default function SSOCallbackPage() {
  return <AuthPage mode="sso-callback" />
}
