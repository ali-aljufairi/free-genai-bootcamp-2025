import type { ReactNode } from "react"
import { publicMetadata } from "@/components/pricing/public-metadata"

export const metadata = publicMetadata(
  "/pricing",
  "Plans & Pricing",
  "Compare Sorami’s Japanese study plans and review subscriptions, payment methods, cancellations and refunds.",
)

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children
}
