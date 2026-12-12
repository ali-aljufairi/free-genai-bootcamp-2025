"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { flashcardsV2Api } from "@/services/api"
import type { Course, Unit, Flashcard, FlashcardConfig, FlashcardSession } from "@/types/api"
import { useUserSettingsStore } from "@/stores/user-settings-store"
import { Check, X } from "lucide-react"

/** One labelled row inside the setup container. */
function SetupRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
            <span className="text-sm text-muted-foreground">{label}</span>
            <div className="w-full sm:w-64">{children}</div>
        </div>
    )
}

export default function StudyCoursesPage() {
    const [courses, setCourses] = useState<Course[]>([])
    const [units, setUnits] = useState<Unit[]>([])
    const [courseId, setCourseId] = useState<number | null>(null)
    const [unitId, setUnitId] = useState<number | null>(null)
    const [session, setSession] = useState<FlashcardSession | null>(null)
    const [cards, setCards] = useState<Flashcard[]>([])
    const [idx, setIdx] = useState(0)
    const [sel, setSel] = useState<number | null>(null)
    const [count, setCount] = useState<number>(10)
    const globalJlptLevel = useUserSettingsStore((s) => s.currentJlptLevel)

    useEffect(() => {
        flashcardsV2Api.courses().then(setCourses).catch(() => setCourses([]))
    }, [])

    useEffect(() => {
        if (courseId != null) {
            flashcardsV2Api.units(courseId).then(setUnits).catch(() => setUnits([]))
        } else {
            setUnits([])
        }
    }, [courseId])

    async function start() {
        if (!courseId) return
        const config: FlashcardConfig = {
            flashcard_type: 'word',
            content_source: 'unit',
            course_id: courseId,
            unit_id: unitId ?? undefined,
            filters: {
                jlpt_levels: globalJlptLevel ? [globalJlptLevel] : [],
                parts_of_speech: [],
                difficulty_levels: [],
                has_kanji: undefined,
            },
            word_options: {
                show_kana: true,
                show_kanji: true,
                show_romaji: false,
                show_english: false,
                show_part_of_speech: false,
                ask_for_kana: false,
                ask_for_kanji: false,
                ask_for_romaji: false,
                ask_for_english: true,
                ask_for_part_of_speech: false,
            },
            kanji_options: undefined,
            card_count: count,
            time_limit: undefined,
            shuffle_options: true,
        }
        const s = await flashcardsV2Api.start(config)
        setSession(s)
        setCards(s.cards)
        setIdx(0)
        setSel(null)
    }

    if (!session) {
        return (
            <div className="mx-auto w-full max-w-2xl">
                <Card className="overflow-hidden">
                    <div className="border-b px-5 py-4 sm:px-6">
                        <h1 className="text-lg font-semibold tracking-tight">Course quiz</h1>
                    </div>

                    <SetupRow label="Course">
                        <Select value={courseId?.toString()} onValueChange={(v) => setCourseId(parseInt(v))}>
                            <SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger>
                            <SelectContent>
                                {courses.map(c => (<SelectItem key={c.id} value={c.id.toString()}>{c.name} (N{c.level})</SelectItem>))}
                            </SelectContent>
                        </Select>
                    </SetupRow>

                    <SetupRow label="Unit (optional)">
                        <Select value={unitId?.toString()} onValueChange={(v) => setUnitId(parseInt(v))}>
                            <SelectTrigger><SelectValue placeholder="All units" /></SelectTrigger>
                            <SelectContent>
                                {units.map(u => (<SelectItem key={u.id} value={u.id.toString()}>{u.path} — {u.name}</SelectItem>))}
                            </SelectContent>
                        </Select>
                    </SetupRow>

                    <SetupRow label="Card count">
                        <Select value={count.toString()} onValueChange={(v) => setCount(parseInt(v))}>
                            <SelectTrigger><SelectValue placeholder="10" /></SelectTrigger>
                            <SelectContent>
                                {[5, 10, 15, 20].map(n => (<SelectItem key={n} value={n.toString()}>{n}</SelectItem>))}
                            </SelectContent>
                        </Select>
                    </SetupRow>

                    <div className="flex justify-end px-5 py-4 sm:px-6">
                        <Button onClick={start} disabled={!courseId}>Start</Button>
                    </div>
                </Card>
            </div>
        )
    }

    const card = cards[idx]
    function choose(i: number) {
        if (sel !== null) return
        setSel(i)
        setTimeout(() => {
            if (idx < cards.length - 1) { setIdx(x => x + 1); setSel(null) }
        }, 250)
    }

    return (
        <div className="mx-auto w-full max-w-2xl">
            <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b px-5 py-3 text-xs text-muted-foreground sm:px-6">
                    <span>Question</span>
                    <span className="tabular-nums">{idx + 1} / {cards.length}</span>
                </div>

                <div className="flex flex-col items-center gap-2 border-b px-5 py-10 text-center sm:px-6">
                    {card.question.kanji && <div className="text-5xl font-semibold">{card.question.kanji}</div>}
                    {card.question.kana && <div className="text-lg text-muted-foreground">{card.question.kana}</div>}
                </div>

                <ul className="divide-y">
                    {card.options.map((opt, i) => {
                        const isCorrect = i === card.correct_index
                        const isChosen = sel === i
                        const answered = sel !== null
                        const tone = !answered
                            ? "text-foreground"
                            : isCorrect
                                ? "text-green-700 dark:text-green-400"
                                : isChosen
                                    ? "text-destructive"
                                    : "text-muted-foreground opacity-70"
                        return (
                            <li key={i}>
                                <button
                                    type="button"
                                    onClick={() => choose(i)}
                                    className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6 ${tone}`}
                                >
                                    <span>{opt.english || opt.kana || opt.romaji || opt.kanji}</span>
                                    {answered && isCorrect && <Check className="h-4 w-4 shrink-0" aria-label="Correct" />}
                                    {answered && isChosen && !isCorrect && <X className="h-4 w-4 shrink-0" aria-label="Incorrect" />}
                                </button>
                            </li>
                        )
                    })}
                </ul>
            </Card>
        </div>
    )
}
