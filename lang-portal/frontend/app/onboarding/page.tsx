import Onboarding from "@/components/learn/onboarding"

export const metadata = { title: "Your Japanese study goal", robots: { index: false, follow: false } }

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; completed?: string }>
}) {
  const { course, completed } = await searchParams
  return <Onboarding course={course} completed={completed === "1"} />
}
