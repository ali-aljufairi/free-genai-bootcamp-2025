import { AuthPage } from "@/components/auth/auth-page"

export const metadata = {
  title: "Sign in",
  alternates: { canonical: null },
  robots: { index: false, follow: false },
}

export default function SignInPage() {
  return <AuthPage mode="sign-in" />
}
