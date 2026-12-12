import { AuthPage } from "@/components/auth/auth-page"

export const metadata = {
  title: "Sign up",
  alternates: { canonical: null },
  robots: { index: false, follow: false },
}

export default function SignUpPage() {
  return <AuthPage mode="sign-up" />
}
