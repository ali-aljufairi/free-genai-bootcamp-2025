type PracticeWord = readonly [
  written: string,
  pronunciation: string,
  answer: string,
  example: string,
  meaning: string,
]
export type IntroLesson = {
  slug: string
  level: number
  name: string
  heading: string
  summary: string
  words: readonly PracticeWord[]
}

export const freeLessonHistoryNotice = "Free lesson results don’t count toward saved study history."

export const lessons: IntroLesson[] = [
  {
    slug: "hiragana",
    level: 0,
    name: "From zero",
    heading: "Your first five hiragana",
    summary:
      "Meet あ, い, う, え and お. Listen to the five vowel sounds and spot them in everyday Japanese words.",
    words: [
      ["あ", "あ", "a", "あめ", "Rain"],
      ["い", "い", "i", "いぬ", "Dog"],
      ["う", "う", "u", "うみ", "Sea"],
      ["え", "え", "e", "えき", "Station"],
      ["お", "お", "o", "おちゃ", "Tea"],
    ],
  },
  {
    slug: "jlpt-n5",
    level: 5,
    name: "JLPT N5",
    heading: "The world around you",
    summary:
      "Learn five basic Japanese nouns for things you can see. Practice their kanji, hiragana readings and meanings in simple sentences.",
    words: [
      ["空", "そら", "Sky", "空は青いです。", "The sky is blue."],
      ["猫", "ねこ", "Cat", "猫がいます。", "There’s a cat."],
      ["水", "みず", "Water", "水をください。", "Water, please."],
      ["山", "やま", "Mountain", "あの山は高いです。", "That mountain is tall."],
      ["鳥", "とり", "Bird", "鳥が飛んでいます。", "A bird is flying."],
    ],
  },
  {
    slug: "jlpt-n4",
    level: 4,
    name: "JLPT N4",
    heading: "Making plans",
    summary:
      "Practice verbs and nouns for making arrangements, getting ready and meeting friends in Japanese.",
    words: [
      ["約束", "やくそく", "Promise", "約束を守ります。", "I’ll keep my promise."],
      ["準備", "じゅんび", "Preparation", "旅行の準備をします。", "I’ll get ready for the trip."],
      ["予約", "よやく", "Reservation", "ホテルの予約をしました。", "I booked a hotel."],
      ["急ぐ", "いそぐ", "To hurry", "駅まで急ぎました。", "I hurried to the station."],
      ["遅れる", "おくれる", "To be late", "少し遅れます。", "I’ll be a little late."],
    ],
  },
  {
    slug: "jlpt-n3",
    level: 3,
    name: "JLPT N3",
    heading: "Expressing a point of view",
    summary:
      "Connect intermediate Japanese vocabulary to real discussions about opinions, decisions and results.",
    words: [
      ["賛成", "さんせい", "Agreement", "その案に賛成です。", "I agree with that proposal."],
      ["判断", "はんだん", "Judgment", "自分で判断します。", "I’ll judge for myself."],
      ["影響", "えいきょう", "Influence", "彼の影響を受けました。", "He influenced me."],
      ["結果", "けっか", "Result", "結果を待っています。", "I’m waiting for the result."],
      ["解決", "かいけつ", "Solution", "問題の解決を急ぎます。", "We’ll work quickly to solve the problem."],
    ],
  },
  {
    slug: "jlpt-n2",
    level: 2,
    name: "JLPT N2",
    heading: "Reading the news",
    summary:
      "Recognize vocabulary used in Japanese reporting and formal writing, from trends and forecasts to policy changes.",
    words: [
      ["傾向", "けいこう", "Trend", "売り上げは増加傾向にある。", "Sales are trending upward."],
      ["方針", "ほうしん", "Policy", "会社は方針を変えた。", "The company changed its policy."],
      ["措置", "そち", "Measure", "政府は緊急措置を取った。", "The government took emergency measures."],
      ["見通し", "みとおし", "Outlook", "景気の見通しは明るい。", "The economic outlook is bright."],
      ["維持", "いじ", "Maintenance", "品質の維持に努める。", "We work to maintain quality."],
    ],
  },
  {
    slug: "jlpt-n1",
    level: 1,
    name: "JLPT N1",
    heading: "Subtle distinctions",
    summary:
      "Read nuanced Japanese in context. Match five advanced expressions to their closest English meanings.",
    words: [
      ["顕著", "けんちょ", "Marked", "その差は顕著だ。", "The difference is striking."],
      ["緻密", "ちみつ", "Meticulous", "緻密な計画を立てた。", "We made a meticulous plan."],
      ["妥当", "だとう", "Reasonable", "その判断は妥当だ。", "That judgment is reasonable."],
      ["曖昧", "あいまい", "Ambiguous", "曖昧な返事をした。", "I gave a vague reply."],
      ["巧妙", "こうみょう", "Ingenious", "巧妙な仕掛けに驚いた。", "The ingenious mechanism surprised me."],
    ],
  },
]
export const getLesson = (slug: string) => lessons.find((lesson) => lesson.slug === slug)
