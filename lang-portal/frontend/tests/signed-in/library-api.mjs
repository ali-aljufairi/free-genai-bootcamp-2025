import { ApiError } from "../../lib/api-client.ts"

const words = {
  id: 44,
  kanji: "空",
  kana: "そら",
  romaji: "sora",
  english: "Sky",
  jlpt: 5,
  part_of_speech: "noun",
}
const kanji = { id: 36, character: "山", meanings: ["Mountain"], jlpt: 5, onyomi: "サン", kunyomi: "やま" }
const mountainPass = {
  id: 37,
  character: "峠",
  meanings: ["Mountain pass"],
  kunyomi: "とうげ",
  frequency: 1839,
}

export function library(user, created_at) {
  const { noGroups, failOnce, missingStatus } = window.scenario
  const failures = new Set(failOnce)
  const groups = noGroups
    ? []
    : [
        {
          id: 111,
          name: "Favorites",
          description: null,
          user_id: user.id,
          word_count: 1,
          kanji_count: window.scenario.emptyFavoriteKanji ? 0 : 1,
          created_at,
        },
      ]
  const points = window.scenario.grammarSamples ?? [
    { id: 71, key: "です", base_form: "です", level: "N5", structure: "Noun + です", is_learned: false },
    { id: 73, key: "〜ながら", base_form: "ながら", level: "N4", structure: null, is_learned: true },
  ]
  return function request(method, url, payload) {
    const { pathname, searchParams } = new URL(url, location.href)
    const path = pathname.replace(/^\/api\/langportal\//, "")
    if (failures.delete(method + " " + path)) throw new ApiError("Fixture request denied", { status: 403 })
    if (method === "get" && path === "grammar") return structuredClone(points)
    if (method === "get" && /^grammar\/\d+$/.test(path)) {
      const point = points.find((item) => path === "grammar/" + item.id)
      if (!point) throw new ApiError("Grammar point not found", { status: 404 })
      const result =
        point.id === 71
          ? {
              ...point,
              examples: [{ id: 5, japanese: "山です。", english: "It is a mountain." }],
              furigana:
                searchParams.get("furigana") === "1"
                  ? [[{ start: 0, end: 1, kana: "やま", level: 0 }]]
                  : undefined,
              readings: [{ kanji: "山", reading: "やま", position: 0 }],
              details: { meaning: "A polite ending.", notes: null, caution: null, fun_fact: null },
            }
          : { ...point, examples: point.examples ?? null, readings: null, details: point.details ?? null }
      if (missingStatus) delete result.is_learned
      return result
    }
    if (method === "post" && path === "grammar/71/learned") {
      points[0].is_learned = true
      return { grammar_id: 71, message: "Grammar point marked as learned" }
    }
    if (method === "get" && path === "groups") return structuredClone(groups)
    if (method === "post" && path === "groups") {
      const group = {
        id: 111 + groups.length,
        name: payload.name,
        description: payload.description ?? null,
        user_id: user.id,
        word_count: 0,
        kanji_count: 0,
        created_at,
      }
      groups.push(group)
      return { ...group }
    }
    if (method === "put" && path === "users/me/favorite_group") {
      const id = payload.group_id
      if (id !== null && !groups.some((group) => group.id === id))
        throw new ApiError("Not yours", { status: 403 })
      user.favorite_group_id = id
      return { success: true }
    }

    if (method === "get" && ["words/search", "kanji"].includes(path)) {
      const isWord = path === "words/search"
      const field = isWord ? "word_count" : "kanji_count"
      const ids = searchParams.get("group_id")?.split(",") ?? []
      const matches = ids.every((id) => groups.find((group) => group.id === Number(id))?.[field])
      const group_ids = groups.filter((group) => group[field]).map((group) => group.id)
      const q = searchParams.get("q")
      const entry = q === "峠" ? (isWord ? null : mountainPass) : isWord ? words : kanji
      const items = matches && q !== "empty" && entry ? [{ ...entry, group_ids }] : []
      const result = {
        items: structuredClone(items),
        total: items.length > 0 && q === "峠" ? 21 : items.length,
      }
      return isWord
        ? result
        : {
            ...result,
            page: 1,
            page_size: Number(searchParams.get("limit") || 20),
            total_pages: items.length,
          }
    }

    const match = /^groups\/(\d+)(?:\/(words|kanji)(?:\/(\d+))?)?$/.exec(path)
    if (!match) return
    const [, id, kind, item] = match
    const group = groups.find((row) => row.id === Number(id))
    if (!group) throw new ApiError("Group not found", { status: 404 })
    if (!kind && method === "delete") {
      groups.splice(groups.indexOf(group), 1)
      if (user.favorite_group_id === group.id) user.favorite_group_id = null
      return { success: true }
    }
    if (!kind && method === "put") {
      Object.assign(group, payload)
      return { ...group }
    }
    const [field, entry] = kind === "words" ? ["word", words] : ["kanji", kanji]
    if (kind && method === "post" && !item && payload[field + "_id"] === entry.id) {
      group[field + "_count"] = 1
      return { success: true }
    }
    if (kind && method === "delete" && Number(item) === entry.id) {
      group[field + "_count"] = 0
      return { success: true }
    }
  }
}
