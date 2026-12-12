import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function NotFound() {
    return (
        <div className="flex min-h-[60vh] w-full items-center justify-center px-[var(--gutter)]">
            <div className="glass-card w-full max-w-md text-center">
                <div className="border-b border-border px-6 py-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">404</p>
                    <h1 className="mt-1 text-lg font-semibold">Page not found</h1>
                </div>
                <div className="px-6 py-5">
                    <p className="text-sm text-muted-foreground">The page you’re looking for doesn’t exist.</p>
                    <div className="mt-5">
                        <Button asChild variant="outline" size="sm">
                            <Link href="/">Return to home</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
}
