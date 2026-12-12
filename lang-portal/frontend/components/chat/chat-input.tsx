import { modelID } from "@/ai/providers";
import { SystemPromptID, defaultPrompt } from "@/ai/prompts";
import { availableModels, availablePrompts } from "@/ai/config";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { ArrowUp, Check } from "lucide-react";
import { useState } from "react";

interface ChatInputProps {
    input: string;
    handleInputChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
    handleSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    isLoading: boolean;
    selectedModel: modelID;
    setSelectedModel: (model: modelID) => void;
    selectedPrompt?: SystemPromptID;
    setSelectedPrompt?: (prompt: SystemPromptID) => void;
}

const pickerButton =
    "text-xs text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm px-1 py-0.5";

const pickerPanel =
    "absolute bottom-9 z-10 w-[200px] rounded-sm border border-border bg-popover p-1 text-popover-foreground shadow-sm";

const pickerItem = (selected: boolean) =>
    `flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:text-foreground ${
        selected ? "text-foreground font-medium" : "text-muted-foreground"
    }`;

export function ChatInput({
    input,
    handleInputChange,
    handleSubmit,
    isLoading,
    selectedModel,
    setSelectedModel,
    selectedPrompt = defaultPrompt,
    setSelectedPrompt,
}: ChatInputProps) {
    const [showModelPicker, setShowModelPicker] = useState(false);
    const [showPromptPicker, setShowPromptPicker] = useState(false);

    // Get current model label
    const currentModelLabel = availableModels.find(m => m.id === selectedModel)?.label || selectedModel.split('-')[0].charAt(0).toUpperCase() + selectedModel.split('-')[0].slice(1);

    // Get current prompt label
    const currentPromptLabel = availablePrompts.find(p => p.id === selectedPrompt)?.label || selectedPrompt;

    return (
        <form onSubmit={handleSubmit} className="w-full">
            <div className="relative w-full">
                <ShadcnTextarea
                    className="resize-none w-full rounded-sm border-border bg-background pr-12 pt-3 pb-12 focus-visible:ring-1"
                    value={input}
                    autoFocus
                    placeholder="Type your message..."
                    onChange={handleInputChange}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            if (input.trim() && !isLoading) {
                                // @ts-expect-error err
                                const form = e.target.closest("form");
                                if (form) form.requestSubmit();
                            }
                        }
                    }}
                    onClick={() => {
                        setShowModelPicker(false);
                        setShowPromptPicker(false);
                    }}
                />
                <div className="absolute left-2 bottom-2 flex items-center gap-1">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.preventDefault();
                            setShowModelPicker(!showModelPicker);
                            setShowPromptPicker(false);
                        }}
                        className={pickerButton}
                    >
                        {currentModelLabel} ▾
                    </button>
                    {setSelectedPrompt && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                setShowPromptPicker(!showPromptPicker);
                                setShowModelPicker(false);
                            }}
                            className={pickerButton}
                        >
                            {currentPromptLabel} ▾
                        </button>
                    )}
                    {showModelPicker && (
                        <div className={`${pickerPanel} left-0`}>
                            {availableModels.map((model) => (
                                <button
                                    key={model.id}
                                    type="button"
                                    onClick={() => {
                                        setSelectedModel(model.id);
                                        setShowModelPicker(false);
                                    }}
                                    className={pickerItem(selectedModel === model.id)}
                                >
                                    {model.label}
                                    {selectedModel === model.id && <Check className="h-3 w-3 shrink-0" />}
                                </button>
                            ))}
                        </div>
                    )}
                    {showPromptPicker && setSelectedPrompt && (
                        <div className={`${pickerPanel} left-[150px]`}>
                            {availablePrompts.map((prompt) => (
                                <button
                                    key={prompt.id}
                                    type="button"
                                    onClick={() => {
                                        setSelectedPrompt(prompt.id);
                                        setShowPromptPicker(false);
                                    }}
                                    className={pickerItem(selectedPrompt === prompt.id)}
                                >
                                    {prompt.label}
                                    {selectedPrompt === prompt.id && <Check className="h-3 w-3 shrink-0" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <button
                    type="submit"
                    disabled={isLoading || !input.trim()}
                    aria-label="Send message"
                    className="absolute right-2 bottom-2 flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                >
                    {isLoading ? (
                        <div className="animate-spin h-4 w-4">
                            <svg className="h-4 w-4" viewBox="0 0 24 24">
                                <circle
                                    className="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                    fill="none"
                                />
                                <path
                                    className="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                />
                            </svg>
                        </div>
                    ) : (
                        <ArrowUp className="h-4 w-4" />
                    )}
                </button>
            </div>
        </form>
    );
}
