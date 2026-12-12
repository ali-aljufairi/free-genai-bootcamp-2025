import { UIMessage } from "ai";
import { Skeleton } from "@/components/ui/skeleton";
import { useLayoutEffect, useRef } from "react";
import { Markdown } from "@/components/ui/markdown";

interface ChatMessageProps {
    messages: UIMessage[];
    isLoading: boolean;
}

// Helper function to extract text content from a message
function getMessageContent(message: UIMessage): string {
    // `content` is not part of the UIMessage type in the current AI SDK, but older payloads may carry it
    const legacy = message as UIMessage & { content?: unknown };

    // If content is a string, return it directly
    if (typeof legacy.content === 'string') {
        return legacy.content;
    }

    // If content is an array of parts, extract text from text parts
    if (Array.isArray(legacy.content)) {
        return legacy.content
            .filter((part: any) => part.type === 'text')
            .map((part: any) => part.text)
            .join('');
    }

    // Fallback: try to get text from parts property (new AI SDK format)
    if (message.parts && Array.isArray(message.parts)) {
        return message.parts
            .filter((part: any) => part.type === 'text')
            .map((part: any) => part.text)
            .join('');
    }

    return '';
}

/**
 * Transcript view: each message is a ruled row with a small role label,
 * no bubbles or tinted fills.
 */
export function ChatMessages({ messages, isLoading }: ChatMessageProps) {
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Using useLayoutEffect instead of useEffect for DOM manipulation
    // This runs synchronously after DOM mutations but before browser paint
    useLayoutEffect(() => {
        // Scroll to bottom whenever messages or loading state changes
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, isLoading]);

    return (
        <div className="divide-y divide-border">
            {messages.length === 0 && (
                <div className="px-5 py-8 text-center sm:px-6">
                    <p className="text-sm text-muted-foreground">
                        Start chatting to practice your language skills. The AI will respond in the language you&apos;re learning.
                    </p>
                </div>
            )}

            {messages.map((message) => {
                const content = getMessageContent(message);

                return (
                    <div key={message.id} className="px-5 py-4 sm:px-6">
                        <div className="mb-1 text-xs text-muted-foreground">
                            {message.role === "user" ? "You" : "Language Tutor"}
                        </div>
                        <div className="text-sm">
                            <Markdown>{content}</Markdown>
                        </div>
                    </div>
                );
            })}

            {isLoading && (
                <div className="px-5 py-4 sm:px-6">
                    <Skeleton className="mb-2 h-4 w-[200px]" />
                    <Skeleton className="h-4 w-[150px]" />
                </div>
            )}

            {/* Invisible element to scroll to */}
            <div ref={messagesEndRef} />
        </div>
    );
}
