"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useGenerateQuiz, type QuizQuestion } from "@/hooks/api/useQuiz"
import { toast } from "@/hooks/use-toast"
import { Loader2, BookOpen, CheckCircle2, AlertCircle } from "lucide-react"

interface QuizStudyProps {
  sessionId?: string
  onComplete?: () => void
}

export function QuizStudy({ sessionId, onComplete }: QuizStudyProps) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedOption, setSelectedOption] = useState<string | null>(null)
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null)
  const [showExplanation, setShowExplanation] = useState(false)
  const [level, setLevel] = useState(5) // N5 default
  const [numQuestions, setNumQuestions] = useState(3)
  const [showConfig, setShowConfig] = useState(true)
  const [score, setScore] = useState(0)

  const { mutate: generateQuiz, isPending } = useGenerateQuiz()

  const handleStartQuiz = () => {
    generateQuiz(
      { level, num_questions: numQuestions },
      {
        onSuccess: (data) => {
          setQuestions(data.quiz.questions)
          setCurrentIndex(0)
          setSelectedOption(null)
          setIsCorrect(null)
          setShowExplanation(false)
          setShowConfig(false)
          setScore(0)
        },
        onError: (error) => {
          toast({
            variant: "destructive",
            title: "Failed to generate quiz",
            description:
              error instanceof Error ? error.message : "Please try again",
          })
        }
      }
    )
  }

  const handleOptionSelect = (option: string, correct: boolean) => {
    setSelectedOption(option)
    setIsCorrect(correct)

    if (correct) {
      setScore((prev) => prev + 1)
    }

    setShowExplanation(true)
  }

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1)
      setSelectedOption(null)
      setIsCorrect(null)
      setShowExplanation(false)
    } else {
      // Just show the config/results screen without completing the session
      setShowConfig(true)
    }
  }

  if (showConfig) {
    return (
      <div className="min-h-[600px] space-y-6">
        <Card className="glass-card">
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-xl font-bold">Japanese Grammar Quiz</h3>
              </div>

              {questions.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-center justify-center p-6 bg-gradient-to-br from-blue-500/10 to-blue-600/10 rounded-xl border border-blue-200/20 backdrop-blur-sm">
                    <div className="text-center space-y-2">
                      <div className="flex items-center justify-center gap-2">
                        {score / questions.length >= 0.7 ? (
                          <CheckCircle2 className="h-6 w-6 text-green-500" />
                        ) : (
                          <AlertCircle className="h-6 w-6 text-yellow-500" />
                        )}
                        <h4 className="text-2xl font-bold text-white">
                          {Math.round((score / questions.length) * 100)}%
                        </h4>
                      </div>
                      <p className="text-blue-200">
                        {score} out of {questions.length} correct
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-4 pt-4">
                    <p className="text-sm text-blue-200">Want to keep practicing?</p>
                    <div className="flex gap-4">
                      <Button
                        onClick={() => setShowConfig(false)}
                        variant="outline"
                        className="min-w-[140px]"
                      >
                        Continue Quiz
                      </Button>
                      <Button
                        onClick={handleStartQuiz}
                        className="min-w-[140px]"
                      >
                        New Quiz
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              <p className="text-sm text-muted-foreground">
                Test your Japanese grammar knowledge with our adaptive quiz system.
                Choose your JLPT level and number of questions to get started.
              </p>

              <div className="grid gap-4 pt-4">
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium">JLPT Level</label>
                  <Select
                    value={level.toString()}
                    onValueChange={(value) => setLevel(parseInt(value))}
                  >
                    <SelectTrigger className="w-full bg-muted/50 border-input/50">
                      <SelectValue placeholder="Select level" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">N5 (Beginner)</SelectItem>
                      <SelectItem value="4">N4 (Basic)</SelectItem>
                      <SelectItem value="3">N3 (Intermediate)</SelectItem>
                      <SelectItem value="2">N2 (Advanced)</SelectItem>
                      <SelectItem value="1">N1 (Expert)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium">Number of Questions</label>
                  <Select
                    value={numQuestions.toString()}
                    onValueChange={(value) => setNumQuestions(parseInt(value))}
                  >
                    <SelectTrigger className="w-full bg-muted/50 border-input/50">
                      <SelectValue placeholder="Select number of questions" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 questions</SelectItem>
                      <SelectItem value="5">5 questions</SelectItem>
                      <SelectItem value="10">10 questions</SelectItem>
                      <SelectItem value="15">15 questions</SelectItem>
                      <SelectItem value="20">20 questions</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  onClick={handleStartQuiz}
                  disabled={isPending}
                  className="w-full mt-4"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating Quiz...
                    </>
                  ) : questions.length > 0 ? (
                    "Start New Quiz"
                  ) : (
                    "Start Quiz"
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {!questions.length && (
          <Card className="glass-card">
            <CardContent className="pt-6">
              <h3 className="text-lg font-semibold mb-4">What to Expect</h3>
              <div className="grid gap-4">
                <div className="flex items-start gap-2">
                  <div className="h-2 w-2 mt-2 rounded-full bg-blue-600" />
                  <div>
                    <p className="font-medium">Multiple Choice Questions</p>
                    <p className="text-sm text-muted-foreground">
                      Each question tests your understanding of Japanese grammar points
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="h-2 w-2 mt-2 rounded-full bg-blue-600" />
                  <div>
                    <p className="font-medium">Detailed Explanations</p>
                    <p className="text-sm text-muted-foreground">
                      Learn from your mistakes with comprehensive answer explanations
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="h-2 w-2 mt-2 rounded-full bg-blue-600" />
                  <div>
                    <p className="font-medium">Progress Tracking</p>
                    <p className="text-sm text-muted-foreground">
                      Track your score and see your improvement over time
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  if (questions.length === 0 || isPending) {
    return (
      <div className="flex min-h-[600px] w-full items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-600" />
          <p className="text-sm text-muted-foreground">Loading questions...</p>
        </div>
      </div>
    )
  }

  const currentQuestion = questions[currentIndex]
  const letters = ["A", "B", "C", "D"]

  return (
    <div className="min-h-[600px] space-y-6">
      <Card className="glass-card">
        <CardContent className="pt-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-blue-600" />
                <p className="text-sm font-medium">
                  Question {currentIndex + 1} of {questions.length}
                </p>
              </div>
              <div className="px-3 py-1 rounded-full bg-muted/50 text-sm font-medium">
                {currentQuestion.grammar_point}
              </div>
            </div>

            <div className="text-center space-y-6">
              <h2 className="text-xl font-semibold leading-relaxed">
                {currentQuestion.question}
              </h2>

              <div className="grid gap-3">
                {currentQuestion.choices.map((choice, idx) => (
                  <Button
                    key={idx}
                    variant="outline"
                    onClick={() => handleOptionSelect(choice.text, choice.is_correct)}
                    disabled={selectedOption !== null}
                    className={`w-full p-4 h-auto text-left justify-start ${selectedOption !== null
                      ? choice.is_correct
                        ? "bg-green-500/10 border-green-500/50 text-green-100"
                        : selectedOption === choice.text
                          ? "bg-red-500/10 border-red-500/50 text-red-100"
                          : "opacity-50"
                      : ""
                      }`}
                  >
                    <span className="mr-3 font-mono">{letters[idx]}.</span>
                    {choice.text}
                  </Button>
                ))}
              </div>
            </div>

            {showExplanation && (
              <div className="mt-6 p-4 bg-muted/50 rounded-lg space-y-4">
                <h3 className="font-semibold">Explanation</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {currentQuestion.explanation}
                </p>
                <div className="flex justify-end">
                  <Button onClick={handleNext}>
                    {currentIndex < questions.length - 1 ? "Next Question" : "Complete Quiz"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}