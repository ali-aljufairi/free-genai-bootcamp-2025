import type { Metadata } from "next"
import { MochiStore } from "@/components/coach/mochi-store"

export const metadata: Metadata = {
  title: "Mochi store",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
}

export default function MochiStorePage() {
  return <MochiStore />
}
