const ROW_ONE = [
  { ja: "空", kana: "そら", en: "sky" },
  { ja: "星", kana: "ほし", en: "star" },
  { ja: "月", kana: "つき", en: "moon" },
  { ja: "言葉", kana: "ことば", en: "words" },
  { ja: "夢", kana: "ゆめ", en: "dream" },
  { ja: "旅", kana: "たび", en: "journey" },
  { ja: "光", kana: "ひかり", en: "light" },
  { ja: "夜明け", kana: "よあけ", en: "dawn" },
  { ja: "心", kana: "こころ", en: "heart" },
]

const ROW_TWO = [
  { ja: "話す", kana: "はなす", en: "to speak" },
  { ja: "学ぶ", kana: "まなぶ", en: "to learn" },
  { ja: "見る", kana: "みる", en: "to see" },
  { ja: "書く", kana: "かく", en: "to write" },
  { ja: "覚える", kana: "おぼえる", en: "to remember" },
  { ja: "読む", kana: "よむ", en: "to read" },
  { ja: "聞く", kana: "きく", en: "to listen" },
  { ja: "続ける", kana: "つづける", en: "to keep going" },
]

type Word = (typeof ROW_ONE)[number]

function Row({ words, reverse, speed }: { words: Word[]; reverse?: boolean; speed: string }) {
  // The list is rendered twice so the loop is seamless at -50%.
  const items = [...words, ...words]
  return (
    <div className="flex overflow-hidden">
      <ul
        className="marquee-track flex w-max shrink-0 items-baseline"
        data-reverse={reverse ? "" : undefined}
        style={{ ["--speed" as string]: speed }}
      >
        {items.map((w, i) => (
          <li
            key={`${w.ja}-${i}`}
            aria-hidden={i >= words.length}
            className="group flex items-baseline gap-3 px-8 md:px-12"
          >
            <span
              lang="ja"
              className="font-display text-4xl font-bold text-foreground/85 transition-colors duration-300 group-hover:text-primary md:text-6xl"
            >
              {w.ja}
            </span>
            <span className="flex flex-col leading-tight">
              <span lang="ja" className="text-xs text-muted-foreground md:text-sm">
                {w.kana}
              </span>
              <span className="eyebrow text-[0.62rem] text-muted-foreground/80">{w.en}</span>
            </span>
            <span aria-hidden="true" className="ml-8 text-primary/70 md:ml-12">
              ・
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Two rows of vocabulary drifting in opposite directions. Pauses on hover. */
export function WordMarquee() {
  return (
    <section
      aria-label="Sample vocabulary"
      className="marquee relative border-y border-border py-8 md:py-10"
      style={{
        maskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
        WebkitMaskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
      }}
    >
      <div className="flex flex-col gap-6 md:gap-8">
        <Row words={ROW_ONE} speed="70s" />
        <Row words={ROW_TWO} speed="85s" reverse />
      </div>
    </section>
  )
}
