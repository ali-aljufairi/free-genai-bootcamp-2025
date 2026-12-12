import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { settingsSections } from "../sections"

export function MobileSettingsPage() {
  return (
    <nav aria-label="Settings" className="divide-y">
      {settingsSections.map(({ id, title, description, icon: Icon }) => (
        <Link
          key={id}
          href={`/settings/${id}`}
          className="flex items-center gap-4 px-5 py-5 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <Icon className="size-5 shrink-0 text-sea" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <span className="block font-medium">{title}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      ))}
    </nav>
  )
}
