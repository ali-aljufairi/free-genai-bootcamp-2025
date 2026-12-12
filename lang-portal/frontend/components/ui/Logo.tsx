import Image from "next/image"
import { cn } from "@/lib/utils"

export default function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-[1.8rem] font-semibold tracking-[-0.055em] leading-none", className)}>
      <Image src="/logo.svg" alt={compact ? "Sorami" : ""} width={42} height={42} className="w-[1.42em]" />
      {!compact && "Sorami"}
    </span>
  )
}
