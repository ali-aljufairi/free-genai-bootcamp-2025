import { test } from "node:test"
import assert from "node:assert/strict"
import { begin, save, SessionContentError } from "./session.ts"

const question = {
  id: 381,
  question_id: 79,
  question_text: "空の色は？",
  answers: ["青", "赤"],
  correct_index: 0,
  passage: "<p><ruby>空<rt>そら</rt></ruby>です。<br>晴れ。</p>",
  explanation: "空は青いです。",
}

for (const subject of ["grammar", "reading"]) {
  test(subject + " uses issued IDs, preserves answer zero and retries the exact submission", async () => {
    const requests = []
    let started = 0
    const api = {
      [subject]: {
        start: async () => ({ id: ++started, questions: [question, { ...question, id: 402 }] }),
        submit: async (body) => {
          requests.push(body)
          if (requests.length === 1) throw new Error("offline")
          return {
            session_id: body.session_id,
            total: 2,
            correct_count: 1,
            results: [
              { question_id: 402, user_answer: 1 },
              { question_id: 381, user_answer: 0 },
            ],
          }
        },
      },
    }
    const config = { subject, settings: { use_srs: false } }
    const session = await begin(api, config)
    assert.equal(session.prompts[0].passage, "空（そら）です。\n晴れ。")
    await assert.rejects(() => save(api, session, [0]), /Incomplete/)
    await assert.rejects(() => save(api, session, [0, 1]), /offline/)
    assert.equal((await save(api, session, [0, 1])).correct_count, 1)
    assert.deepEqual(
      requests,
      Array(2).fill({
        session_id: 1,
        answers: [
          { question_id: 381, answer: 0 },
          { question_id: 402, answer: 1 },
        ],
      }),
    )
    assert.equal((await begin(api, config)).id, 2)
  })
}

test("empty review and duplicate question IDs cannot start a session", async () => {
  const settings = { use_srs: true, level: 0 }
  const config = { subject: "grammar", settings }
  const api = { grammar: { start: async () => ({ id: 0, questions: [] }) } }
  await assert.rejects(() => begin(api, config), /No reviews are due/)
  api.grammar.start = async () => ({ id: 5, questions: [question, question] })
  await assert.rejects(() => begin(api, config), SessionContentError)
})

test("flashcards show requested fields only and submit card IDs instead of vocabulary IDs", async () => {
  const card = {
    id: 6,
    item_id: 822,
    correct_index: 0,
    question: { kana: "そら", kanji: "空", english: "sky" },
    options: [{ part_of_speech: "noun" }, { part_of_speech: "verb" }],
  }
  const api = {
    flashcardsV2: {
      start: async () => ({ id: 74, cards: [card] }),
      submit: async (body) => {
        assert.deepEqual(body, { session_id: 74, answers: [{ card_id: 6, answer: 0 }] })
        return { session_id: 74, correct_count: 1, total: 1, results: [{ card_id: 6, user_answer: 0 }] }
      },
    },
  }
  const settings = { flashcard_type: "word", word_options: { show_kana: true, ask_for_part_of_speech: true } }
  const run = await begin(api, { subject: "words", settings })
  assert.deepEqual(run.prompts[0].prompt, ["そら"])
  assert.deepEqual(run.prompts[0].options, ["noun", "verb"])
  assert.equal((await save(api, run, [0])).correct_count, 1)
  api.flashcardsV2.submit = async () => ({
    session_id: 74,
    total: 1,
    correct_count: 0,
    results: [{ card_id: 6, user_answer: 1 }],
  })
  await assert.rejects(() => save(api, run, [0]), /Unexpected study result/)
})

test("kanji meanings are the English field and failed saves propagate conflicts", async () => {
  const card = {
    id: 1,
    question: { character: "空" },
    correct_index: 1,
    options: [{ meanings: "sea" }, { meanings: "sky" }],
  }
  const api = {
    flashcardsV2: {
      start: async () => ({ id: 8, cards: [card] }),
      submit: async () => {
        throw Object.assign(new Error("expired"), { status: 409 })
      },
    },
  }
  const settings = { flashcard_type: "kanji", kanji_options: { show_character: true, ask_for_english: true } }
  const run = await begin(api, { subject: "kanji", settings })
  assert.deepEqual(run.prompts[0].options, ["sea", "sky"])
  await assert.rejects(() => save(api, run, [1]), { status: 409 })
})

test("review resets inherited filters and fields without discarding timing, size or regular practice", async () => {
  const { reviewDefaults } = await import("./review-defaults.ts")
  const regular = {
    level: 2,
    count: 25,
    shuffle: false,
    timerDuration: 60,
    requiredCorrectCount: 4,
    group: 53,
    course: 7,
    unit: 98,
    parts: ["noun"],
    otherLevels: [1, 3],
    show: [false, false, true, false, false],
    ask: [false, true, false, false, false],
    questionType: "long_passage",
    useSRS: false,
  }
  for (const subject of ["words", "kanji", "grammar", "reading"]) {
    const draft = reviewDefaults(subject, regular)
    assert.equal(draft.useSRS, true)
    assert.equal(draft.questionType, "all")
    assert.equal(draft.automaticReview, subject === "words" || subject === "kanji")
    for (const field of ["course", "group", "unit"]) assert.equal(draft[field], null)
    assert.deepEqual(draft.otherLevels, [])
    assert.deepEqual(draft.parts, [])
    assert.equal(draft.ask[3], true)
    assert.equal(draft.show[0], true)
    for (const field of ["count", "timerDuration", "requiredCorrectCount", "shuffle"])
      assert.equal(draft[field], regular[field])
  }
  assert.equal(regular.group, 53)
  assert.equal(regular.show[2], true)
})

test("automatic review accepts a sparse card with an alternate reading and rejects duplicates", async () => {
  const card = {
    id: 6,
    question: { character: "空" },
    correct_index: 0,
    options: [{ onyomi: "クウ" }, { onyomi: "カイ" }],
  }
  const api = { flashcardsV2: { start: async () => ({ id: 5, cards: [card] }) } }
  const config = {
    subject: "kanji",
    settings: {
      content_source: "srs",
      flashcard_type: "kanji",
      automatic_review: true,
      kanji_options: { show_character: true, ask_for_english: true },
    },
  }
  const session = await begin(api, config)
  assert.deepEqual(session.prompts[0].options, ["クウ", "カイ"])
  await assert.rejects(
    () => begin(api, { ...config, settings: { ...config.settings, automatic_review: false } }),
    SessionContentError,
  )
  api.flashcardsV2.start = async () => ({ id: 5, cards: [card, { ...card, id: 7 }] })
  await assert.rejects(() => begin(api, config), /repeated/)
  api.flashcardsV2.start = async () => ({
    id: 5,
    cards: [{ ...card, question: { character: "空", onyomi: "クウ" } }],
  })
  await assert.rejects(() => begin(api, config), /gives away/)
  api.flashcardsV2.start = async () => ({
    id: 5,
    cards: [{ ...card, options: [{ onyomi: "カイ" }, { onyomi: " カイ " }] }],
  })
  await assert.rejects(() => begin(api, config), /repeated/)
})

test("combined kanji practice keeps sparse choices and retries the original shuffled pick", async () => {
  const card = {
    id: 901,
    question: { character: "千" },
    correct_index: 1,
    options: [
      { meanings: "north" },
      { onyomi: "セン", meanings: "thousand" },
      { onyomi: "ゴ", meanings: "five" },
    ],
  }
  const requests = []
  const api = {
    flashcardsV2: {
      start: async () => ({ id: 74, cards: [card] }),
      submit: async (body) => {
        requests.push(body)
        if (requests.length === 1) throw new Error("offline")
        return { session_id: 74, correct_count: 1, total: 1, results: [{ card_id: 901, user_answer: 1 }] }
      },
    },
  }
  const config = {
    subject: "kanji",
    settings: {
      flashcard_type: "kanji",
      kanji_options: { show_character: true, ask_for_onyomi: true, ask_for_english: true },
      shuffle_options: true,
    },
  }
  const run = await begin(api, config)
  assert.deepEqual(run.prompts[0].prompt, ["千"])
  assert.deepEqual(run.prompts[0].options, ["north", "セン · thousand", "ゴ · five"])
  assert.equal(run.prompts[0].correct, 1)
  await assert.rejects(() => save(api, run, [1]), /offline/)
  assert.equal((await save(api, run, [1])).correct_count, 1)
  assert.deepEqual(requests, Array(2).fill({ session_id: 74, answers: [{ card_id: 901, answer: 1 }] }))
  await assert.rejects(
    () =>
      begin(api, {
        ...config,
        settings: { ...config.settings, kanji_options: { show_character: true, ask_for_kunyomi: true } },
      }),
    SessionContentError,
  )
})
