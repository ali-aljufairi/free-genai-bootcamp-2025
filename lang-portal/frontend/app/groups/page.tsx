import { Suspense } from "react"
import { LibraryLoading } from "@/components/vocabulary/library-controls"
import { GroupsBrowser } from "./groups-browser"

export const metadata = { title: "Groups", robots: { index: false } }

export default function GroupsPage() {
  return (
    <Suspense fallback={<LibraryLoading label="Loading groups…" />}>
      <GroupsBrowser />
    </Suspense>
  )
}
