import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65dvh] max-w-3xl flex-col items-center justify-center gap-4 px-5 text-center">
      <Image src="/mochi/think.svg" alt="" width={230} height={205} />
      <h1 className="text-4xl font-bold tracking-tight">We lost that page.</h1>
      <p className="text-muted-foreground">Check the link or start a new lesson.</p>
      <Link href="/learn" className="action mt-2">
        Explore lessons <ArrowRight />
      </Link>
    </div>
  )
}
