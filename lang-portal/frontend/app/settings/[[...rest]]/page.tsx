import { SettingsPage } from "@/components/settings/settings-page"

export const metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
}

export default async function Page({ params }: { params: Promise<{ rest?: string[] }> }) {
  const { rest } = await params
  return <SettingsPage section={rest?.[0]} />
}
