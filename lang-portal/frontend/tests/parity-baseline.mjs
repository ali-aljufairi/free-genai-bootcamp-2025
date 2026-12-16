import { readdirSync } from "node:fs"
import { join, sep } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

const pages = [
  "/",
  "/business-info",
  "/dashboard",
  "/grammar",
  "/grammar/[id]",
  "/groups",
  "/pricing",
  "/privacy",
  "/settings/[[...rest]]",
  "/sign-in/[[...sign-in]]",
  "/sign-up/[[...sign-up]]",
  "/sso-callback",
  "/terms",
  "/vocabulary",
  "/srs-review",
  "/srs-review/grammar",
  "/srs-review/vocabulary",
  "/study",
  "/study/[type]/[id]",
  "/study/clips",
  "/study/companion-study/[id]",
  "/study/courses",
  "/study/flashcards",
  "/study/flashcards/kanji",
  "/study/flashcards/words",
  "/study/grammar",
  "/study/kanji",
  "/study/reading",
  "/study/word-builder",
  "/study/words",
]

const proxyMethods = ["GET", "POST", "PUT", "PATCH", "DELETE"]
const handlers = {
  "/api/agent/[...path]": proxyMethods,
  "/api/analyze-speech": ["POST"],
  "/api/chat": ["POST"],
  "/api/companion-study/save": ["POST"],
  "/api/flashcards/courses": ["GET"],
  "/api/flashcards/courses/[courseId]/units": ["GET"],
  "/api/flashcards/history": ["GET"],
  "/api/flashcards/start": ["POST"],
  "/api/flashcards/submit": ["POST"],
  "/api/generate-image": ["POST"],
  "/api/pronunciation": ["POST"],
  "/api/health": ["GET"],
  "/api/media-clips/sync": ["POST"],
  "/api/media-clips/transcribe": ["HEAD", "POST"],
  "/api/langportal/[...path]": proxyMethods,
  "/api/speech-study/save": ["POST"],
  "/api/subscription/cancel": ["POST"],
  "/api/subscription/verify": ["GET"],
  "/api/transcribe": ["POST"],
  "/api/users/me": ["GET"],
  "/api/writing/[...path]": proxyMethods,
}

const root = fileURLToPath(new URL("../", import.meta.url))
const app = join(root, "app")
const failures = []
const entries = { page: new Map(), route: new Map() }

function shape(path) {
  return path.replace(/\[([.]{3})?[^[\]]+\]/g, "[$1param]")
}

for (const file of readdirSync(app, { recursive: true })) {
  const segments = file.split(sep)
  const match = /^(page|route)\.[jt]sx?$/.exec(segments.pop())
  if (!match || segments.some((part) => part.startsWith("_") || part.startsWith("@"))) continue
  const path = "/" + segments.filter((part) => !/^\(.+\)$/.test(part)).join("/")
  const index = entries[match[1]]
  if (index.has(shape(path))) failures.push(`Duplicate ${match[1]} for ${path}`)
  index.set(shape(path), join(app, file))
}

const options = {
  allowJs: true,
  jsx: ts.JsxEmit.Preserve,
  noEmit: true,
  noLib: true,
  types: [],
  baseUrl: root,
  paths: { "@/*": ["./*"] },
  moduleResolution: ts.ModuleResolutionKind.Bundler,
}
const host = ts.createCompilerHost(options)
host.resolveModuleNames = (names, from) =>
  names.map((name) =>
    name.startsWith(".") || name.startsWith("@/")
      ? ts.resolveModuleName(name, from, options, host).resolvedModule
      : undefined,
  )
const program = ts.createProgram([...entries.page.values(), ...entries.route.values()], options, host)
const checker = program.getTypeChecker()

function checkExports(kind, path, required) {
  const file = entries[kind].get(shape(path))
  if (!file) {
    failures.push(`Missing ${kind} ${path}`)
    return
  }
  const source = program.getSourceFile(file)
  for (const diagnostic of program.getSyntacticDiagnostics(source)) {
    failures.push(`${path} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`)
  }
  const moduleSymbol = checker.getSymbolAtLocation(source)
  const exports = moduleSymbol ? checker.getExportsOfModule(moduleSymbol) : []
  for (const name of required) {
    const symbol = exports.find((item) => item.name === name)
    if (
      !symbol ||
      symbol.declarations?.some(ts.isTypeOnlyExportDeclaration) ||
      !checker.getTypeOfSymbol(symbol).getCallSignatures().length
    ) {
      failures.push(`${path} lacks a callable ${name} export`)
    }
  }
}

for (const path of pages) checkExports("page", path, ["default"])
for (const [path, methods] of Object.entries(handlers)) checkExports("route", path, methods)

function checkValues(path, expected, select, followImports = true) {
  const file = entries.page.get(shape(path))
  if (!file) return
  const seen = new Set()
  const missing = new Set(expected)
  function visit(node) {
    if (ts.isTypeNode(node) || seen.has(node)) return
    if (ts.isSourceFile(node)) seen.add(node)
    const lazyImport = ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
    if (lazyImport || ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = lazyImport ? node.arguments[0] : node.moduleSpecifier
      if (!followImports || node.isTypeOnly || node.importClause?.isTypeOnly || !specifier) return
      const dependency = checker.getSymbolAtLocation(specifier)?.valueDeclaration
      if (dependency && ts.isSourceFile(dependency)) visit(dependency)
      return
    }
    missing.delete(select(node))
    ts.forEachChild(node, visit)
  }
  visit(program.getSourceFile(file))
  if (missing.size) failures.push(`${path} missing contract values: ${[...missing].join(", ")}`)
}

function optionId(node) {
  if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
    return node.initializer.text.replace(/^\/study\//, "")
  }
}

function field(node) {
  if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) return node.name.text
}

checkValues(
  "/study",
  [
    "words",
    "kanji",
    "grammar",
    "reading",
    "chat",
    "word-builder",
    "drawing",
    "agent",
    "speech",
    "companion-study",
  ],
  optionId,
)

const sharedSession = "/study/[type]/[id]"
const chatPage = "/study/chat/[id]"
const hasChatPage = entries.page.has(shape(chatPage))
const chatSession = hasChatPage ? chatPage : sharedSession
if (hasChatPage) checkExports("page", chatPage, ["default"])

const sessionTypes = ["flashcards", "words", "kanji", "quiz", "chat", "drawing", "agent", "speech"]
checkValues(
  sharedSession,
  sessionTypes.filter((type) => type !== "chat" || !hasChatPage),
  (node) => {
    if (ts.isCaseClause(node)) return node.expression.text
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken) {
      return ts.isStringLiteralLike(node.left) ? node.left.text : node.right.text
    }
  },
  false,
)

checkValues(
  chatSession,
  [
    "Grammar-Explainer",
    "sentence-construction",
    "japanese-only",
    "grammar-focus",
    "conversation-partner",
    "speech-analysis-japanese",
    "vocabulary-builder",
  ],
  optionId,
)
checkValues(chatSession, ["selectedModel", "selectedPrompt"], field)
checkValues(
  sharedSession,
  ["learning_goal", "target_word", "target_sentence", "kanji_id", "transcription"],
  field,
)
checkValues(
  "/study/companion-study/[id]",
  ["assistant_id", "user_transcript", "assistant_transcript", "duration_seconds"],
  field,
)
checkValues(
  "/study/word-builder",
  ["jlpt_level", "time_limit", "formed_words", "total_attempts", "time_spent", "refresh_count"],
  field,
)
checkValues(
  "/vocabulary",
  ["q", "jlpt", "group_id", "part_of_speech", "has_kanji", "correct_count", "onyomi", "kunyomi"],
  field,
)

function checkFlashcards(path, fields, filters) {
  checkValues(
    path,
    [
      "content_source",
      "jlpt_levels",
      "shuffle_options",
      "required_correct_count",
      ...filters,
      ...fields.flatMap((name) => [`ask_for_${name}`, `show_${name}`]),
    ],
    field,
  )
}
checkFlashcards(
  "/study/words",
  ["kana", "kanji", "romaji", "english", "part_of_speech"],
  ["course_id", "unit_id", "parts_of_speech"],
)
checkFlashcards("/study/kanji", ["character", "onyomi", "kunyomi", "english"], ["group_id"])

function optionValue(node) {
  if (ts.isPropertyAssignment(node)) return node.name.text
  if (ts.isJsxAttribute(node) && node.name.text === "value") return node.initializer?.text
}
checkValues("/study/grammar", ["grammar_choice", "passage_grammar", "sentence_composition"], optionValue)
checkValues(
  "/study/reading",
  [
    "information_search",
    "long_passage",
    "medium_passage",
    "reading_comprehensive",
    "reading_topic",
    "short_passage",
  ],
  optionValue,
)
checkValues(
  "/settings/[[...rest]]",
  ["hide_english", "ui_language", "timezone", "daily_review_target", "current_jlpt_level"],
  field,
)

if (failures.length) {
  console.error(failures.join("\n"))
  process.exitCode = 1
} else {
  console.log(
    `Source checks passed against 6f0b5f4 for ${pages.length} pages, ${Object.keys(handlers).length} handlers, ` +
      `${Object.values(handlers).flat().length} method exports and selected feature contracts.`,
  )
  console.log("Browser, authentication, service responses and persistence still require integration tests.")
}
