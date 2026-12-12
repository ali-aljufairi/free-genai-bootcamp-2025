'use client';

import React from 'react';
import { StudyPanel, StudySection } from "@/components/study/shared/study-panel";
import { Button } from "@/components/ui/button";
import { Mic, MicOff, Image as ImageIcon, FileText, Loader2, FileSearch } from "lucide-react";
import { useSpeechStudy } from "@/hooks/api/use-speech-study";
import { Skeleton } from "@/components/ui/skeleton";
import { Markdown } from "@/components/ui/markdown";

interface SpeechStudyProps {
    sessionId: string;
    onComplete: () => void;
}

export function SpeechStudy({ sessionId, onComplete }: SpeechStudyProps) {
    const {
        transcription,
        generatedImage,
        analysisResult,
        isProcessing,
        isRecording,
        isAnalyzing,
        recordingTime,
        audioLevel,
        error,
        startRecording,
        stopRecording,
        formatTime
    } = useSpeechStudy(sessionId);

    return (
        <div className="min-h-screen w-full p-4 md:p-6 lg:p-8">
            <StudyPanel>
                <StudySection className="space-y-6">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <Mic className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            <h3 className="text-lg font-semibold">Speech to Image Study</h3>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Speak into your microphone to describe a scenario in Japanese or English.
                            Our AI will transcribe your speech, analyze it, and generate an image based on your description.
                        </p>
                    </div>

                    <div className="flex flex-col items-center gap-4 border-t border-border pt-6">
                        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-xs border border-border p-6">
                            <div className="flex h-24 w-full items-center justify-center">
                                {isRecording ? (
                                    <div className="h-16 w-full overflow-hidden rounded-xs bg-muted">
                                        <div
                                            className="h-full bg-primary transition-[width] duration-100"
                                            style={{
                                                width: `${audioLevel * 100}%`,
                                                opacity: 0.5 + (audioLevel * 0.5)
                                            }}
                                        />
                                    </div>
                                ) : (
                                    <div className="font-mono text-4xl tabular-nums text-muted-foreground">
                                        {formatTime(recordingTime)}
                                    </div>
                                )}
                            </div>

                            <Button
                                onClick={isRecording ? stopRecording : startRecording}
                                disabled={isProcessing}
                                variant={isRecording ? "destructive" : "default"}
                                size="lg"
                                className="w-full md:w-auto min-w-[200px]"
                            >
                                {isProcessing ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Processing...
                                    </>
                                ) : isRecording ? (
                                    <>
                                        <MicOff className="mr-2 h-4 w-4" />
                                        Stop Recording
                                    </>
                                ) : (
                                    <>
                                        <Mic className="mr-2 h-4 w-4" />
                                        Start Recording
                                    </>
                                )}
                            </Button>
                        </div>

                        {error && (
                            <p className="text-sm text-destructive">{error}</p>
                        )}
                    </div>
                </StudySection>

                {transcription && (
                    <StudySection className="space-y-3">
                        <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            <h3 className="text-base font-semibold">Your Transcription</h3>
                        </div>
                        <p className="rounded-xs border border-border p-4 text-sm">{transcription}</p>
                    </StudySection>
                )}

                {(isAnalyzing || analysisResult) && (
                    <StudySection className="space-y-3">
                        <div className="flex items-center gap-2">
                            <FileSearch className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            <h3 className="text-base font-semibold">Speech Analysis</h3>
                            {isAnalyzing && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                        </div>
                        {isAnalyzing && !analysisResult ? (
                            <div className="space-y-2">
                                <Skeleton className="h-4 w-full rounded-xs" />
                                <Skeleton className="h-4 w-[90%] rounded-xs" />
                                <Skeleton className="h-4 w-[85%] rounded-xs" />
                            </div>
                        ) : (
                            <div className="rounded-xs border border-border p-4 text-sm">
                                <Markdown>{analysisResult}</Markdown>
                            </div>
                        )}
                    </StudySection>
                )}

                {generatedImage && (
                    <StudySection className="space-y-3">
                        <div className="flex items-center gap-2">
                            <ImageIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            <h3 className="text-base font-semibold">Generated Image</h3>
                        </div>
                        <div className="overflow-hidden rounded-xs">
                            <img
                                src={generatedImage}
                                alt="Generated scenario"
                                className="h-auto w-full object-cover"
                            />
                        </div>
                        <div className="flex justify-end">
                            <Button onClick={onComplete} variant="outline">
                                Complete Session
                            </Button>
                        </div>
                    </StudySection>
                )}
            </StudyPanel>
        </div>
    );
}