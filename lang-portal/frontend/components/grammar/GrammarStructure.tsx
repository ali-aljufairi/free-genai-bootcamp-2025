import grammar from "./grammar.module.css"

// Restoring line breaks in the imported text relies on its construction labels and footnote markers.
const patternLabel = String.raw`(?:［[^］]+］ *)?(?:Verb|Noun|Adjective|Adverb|Phrase|Particle|Giver|Recipient|Object)(?=[\s［[(（+＋]|\p{Script=Hiragana}|$)`
const patternBoundary = new RegExp(
  String.raw`\r?\n|(?<=[\p{L}\p{N})）])(?<!\([A-Za-z][A-Za-z ]+\)) *(?=${patternLabel})|(?<=］)(?=［[^］]+］(?:Verb|Adjective))`,
  "u",
)
const noteBoundary = new RegExp(
  String.raw`(?=\((?:\d+|\*+)\) +(?![\s+＋→￫]|${patternLabel}[^\n+＋]*[+＋]))`,
  "u",
)

export function GrammarStructure({ structure, className }: { structure: string; className?: string }) {
  const noteStart = structure.search(noteBoundary)
  const patternText = noteStart < 0 ? structure : structure.slice(0, noteStart)
  const patterns = patternText
    .split(patternBoundary)
    .map((pattern) => pattern.trim())
    .filter(Boolean)
  const notes = noteStart < 0 ? [] : structure.slice(noteStart).split(noteBoundary)
  return (
    <div className={className}>
      <ul className={grammar.constructions}>
        {patterns.map((pattern, index) => (
          <li key={index}>{pattern}</li>
        ))}
      </ul>
      {notes.length > 0 && (
        <ul className={grammar.footnotes}>
          {notes.map((note, index) => (
            <li key={index}>{note.trim()}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
