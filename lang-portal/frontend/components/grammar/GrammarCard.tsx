import { StudyLink } from "@/components/study-session/study-link"
import { ArrowRight, CheckCircle2 } from "lucide-react"
import type { GrammarPoint } from "@/hooks/api/useGrammar"
import styles from "@/components/vocabulary/library.module.css"
import { GrammarStructure } from "./GrammarStructure"
import grammar from "./grammar.module.css"

export function GrammarCard({
  point,
  suffix,
  onNavigate,
  onIntent,
}: {
  point: GrammarPoint
  suffix: string
  onNavigate: () => void
  onIntent: () => void
}) {
  return (
    <li>
      <StudyLink
        href={`/grammar/${point.id}${suffix}`}
        id={`point-${point.id}`}
        data-grammar-row
        prefetch={false}
        onIntent={onIntent}
        onNavigate={onNavigate}
        className={grammar.row}
      >
        <span className={styles.kicker}>{point.level}</span>
        <div className={grammar.pattern}>
          <h2 className={styles.term} lang="ja">
            {point.key}
          </h2>
          {point.base_form && point.base_form !== point.key && (
            <span className="text-base text-muted-foreground" lang="ja">
              {point.base_form}
            </span>
          )}
        </div>
        {point.structure && <GrammarStructure structure={point.structure} className={grammar.structure} />}
        <span className={grammar.status}>
          {point.is_learned && (
            <span className={grammar.learned}>
              <CheckCircle2 size={16} aria-hidden /> Learned
            </span>
          )}
          <ArrowRight size={20} aria-hidden />
        </span>
      </StudyLink>
    </li>
  )
}
