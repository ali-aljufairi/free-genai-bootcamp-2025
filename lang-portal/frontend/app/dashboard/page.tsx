import type { Metadata } from "next"
import { Dashboard } from "@/components/dashboard/dashboard"

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
}

export default function DashboardPage() {
  return <Dashboard />
}
