import { ArrowUpRight, Plus } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { PricingComparison } from "@/components/pricing/pricing-comparison"
import { TrialAccess } from "@/components/pricing/trial-access"
import styles from "./pricing.module.css"

const questions = [
  {
    question: "How can I pay?",
    answer:
      "We accept credit cards (Visa, Mastercard, American Express) and debit cards. All payments are processed securely through Stripe.",
  },
  {
    question: "How do I cancel my subscription?",
    answer:
      "Paid subscriptions automatically renew unless cancelled. You may cancel your subscription at any time through your account settings. Cancellation will take effect at the end of your current billing period. A two-month trial code expires automatically without a charge.",
  },
  {
    question: "Can I get a refund for unused days?",
    answer:
      "Refunds are not available for partial subscription periods. If you cancel your subscription, you will not receive a refund for the remaining days in your current billing cycle.",
  },
]

export default function PricingPage() {
  return (
    <>
      <header className={styles.hero} id="pricing-hero">
        <div className={`wrap ${styles.intro}`}>
          <div>
            <h1>
              Plans &amp; <span>pricing</span>
            </h1>
            <p>Choose a plan for your Japanese practice.</p>
          </div>
          <div className={styles.art} aria-hidden="true">
            <svg viewBox="0 0 480 280" fill="none">
              <path
                fill="var(--sky)"
                d="M46 202a26 26 0 0 1 27-26 42 42 0 0 1 81 8 22 22 0 0 1 22 18H46Zm286-110a24 24 0 0 1 23-24 33 33 0 0 1 64 5 19 19 0 0 1 22 19H332Z"
              />
              <path
                fill="var(--sun)"
                d="M92 36q3 20 19 23-16 3-19 23-3-20-19-23 16-3 19-23Zm306 110q3 16 15 19-12 3-15 19-3-16-15-19 12-3 15-19Z"
              />
              <path
                stroke="var(--ice)"
                strokeWidth="4"
                strokeLinecap="round"
                d="M14 226h49m17 0h22m256 0h30m16 0h58"
              />
            </svg>
            <Image src="/mochi/cheer.svg" alt="" width={640} height={569} loading="eager" />
          </div>
        </div>
      </header>

      <div className={`wrap ${styles.body}`}>
        <TrialAccess />
        <section id="pricing-table-section" aria-label="Subscription plans">
          <PricingComparison />
          <p className={styles.consent}>
            By subscribing, you agree to our <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </p>
        </section>

        <section className={styles.billing} aria-labelledby="billing-questions">
          <div>
            <h2 id="billing-questions">Billing questions</h2>
            <Link href="/business-info">
              Business information <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <div>
            {questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>
                  {question} <Plus size={22} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
