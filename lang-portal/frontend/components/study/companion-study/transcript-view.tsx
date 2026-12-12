"use client";

import { useLayoutEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { TranscriptMessage } from "./types";

interface TranscriptViewProps {
    transcriptMessages: TranscriptMessage[];
}

export function TranscriptView({ transcriptMessages }: TranscriptViewProps) {
    const transcriptEndRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [transcriptMessages]);

    return (
        <div className="flex-1 overflow-y-auto min-h-0 px-2 sm:px-4">
            <div className="space-y-3 max-w-4xl mx-auto py-2">
                {transcriptMessages.length === 0 ? (
                    <div className="text-center text-muted-foreground text-sm py-8">
                        Waiting for conversation to start...
                    </div>
                ) : (
                    transcriptMessages.map((message) => (
                        <motion.div
                            key={message.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                        >
                            <div
                                className={`
                                    max-w-[85%] sm:max-w-[75%] rounded-xs px-4 py-2
                                    ${message.role === "user"
                                        ? "bg-muted/40 dark:bg-muted/40 border border-border dark:border-border"
                                        : "bg-muted/40 dark:bg-muted/40 border border-border dark:border-border"
                                    }
                                    ${message.isPartial ? "opacity-70" : ""}
                                `}
                            >
                                <div
                                    className={`text-xs font-semibold mb-1 ${message.role === "user"
                                        ? "text-primary"
                                        : "text-muted-foreground"
                                    }`}
                                >
                                    {message.role === "user" ? "You" : "Assistant"}
                                </div>
                                <div
                                    className={`text-sm ${message.role === "user"
                                        ? "text-primary"
                                        : "text-muted-foreground"
                                    }`}
                                >
                                    {message.text}
                                    {message.isPartial && <span className="opacity-50">...</span>}
                                </div>
                            </div>
                        </motion.div>
                    ))
                )}
                <div ref={transcriptEndRef} />
            </div>
        </div>
    );
}
