"use client"

import { PlansUnavailable } from "@/components/pricing/pricing-comparison"

export default function PricingError({ reset }: { reset: () => void }) {
  return <PlansUnavailable retry={reset} />
}
