"use client";

import "@/styles/globals.css";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        // Log the error to Sentry with additional context
        Sentry.captureException(error, {
            tags: {
                location: 'global-error-boundary',
                component: 'GlobalError',
            },
            extra: {
                errorMessage: error.message,
                errorStack: error.stack,
                errorDigest: error.digest,
                timestamp: new Date().toISOString(),
                userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'server',
            },
        });

        // Log to console for development
        console.error('Global error caught:', error);
    }, [error]);

    // This replaces the root layout, so it sets up the theme itself (dark by default, like the app).
    return (
        <html lang="en" className="dark" suppressHydrationWarning>
            <body className="bg-background text-foreground antialiased">
                <div className="flex min-h-screen items-center justify-center px-[var(--gutter)]">
                    <div className="glass-card w-full max-w-md text-center">
                        <div className="border-b border-border px-6 py-4">
                            <h1 className="text-lg font-semibold">Something went wrong</h1>
                        </div>
                        <div className="px-6 py-5">
                            <p className="text-sm text-muted-foreground">
                                We&apos;re experiencing some technical difficulties. This might be related to our ongoing database migration.
                            </p>
                            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                                <Button size="sm" onClick={reset}>
                                    Try again
                                </Button>
                                {/* Plain anchor: this page replaces the root layout, so client navigation may not be mounted. */}
                                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                                <a href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
                                    Return to home
                                </a>
                            </div>
                            {process.env.NODE_ENV === 'development' && (
                                <details className="mt-5 text-left">
                                    <summary className="cursor-pointer text-sm text-muted-foreground">
                                        Error details (development only)
                                    </summary>
                                    <pre className="mt-2 overflow-auto rounded-sm border border-border bg-muted p-3 text-xs text-muted-foreground">
                                        {error.message}
                                        {error.stack && `\n\n${error.stack}`}
                                    </pre>
                                </details>
                            )}
                        </div>
                    </div>
                </div>
            </body>
        </html>
    );
}
