import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Business Information | Specified Commercial Transactions Act",
  description: "Business information and disclosures in accordance with the Specified Commercial Transactions Act (特定商取引法)",
}

const linkClass = "text-primary underline underline-offset-4 hover:opacity-80"

export default function BusinessInfoPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 md:py-16">
      <div className="overflow-hidden rounded-sm border bg-card">
        <header className="px-6 py-6 md:px-8">
          <h1 className="text-3xl font-bold tracking-tight">Business Information</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            特定商取引法に基づく表記 (Specified Commercial Transactions Act)
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Last updated: {new Date().toLocaleDateString()}</p>
        </header>

        <div className="divide-y divide-border">
          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">1. Business Name</h2>
            <p className="text-foreground/80">Sorami (空見)</p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">2. Business Operator</h2>
            <p className="text-foreground/80">Ali Aljufairi</p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">3. Business Address</h2>
            <p className="text-foreground/80">[Please provide your business address here]</p>
            <p className="text-xs italic text-muted-foreground">
              Note: This should be updated with your actual business registration address.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">4. Contact Information</h2>
            <div className="space-y-2 text-foreground/80">
              <p>
                <strong className="text-foreground">Email:</strong>{" "}
                <a href="mailto:support@aljufairi.org" className={linkClass}>
                  support@aljufairi.org
                </a>
              </p>
              <p>
                <strong className="text-foreground">Website:</strong>{" "}
                <a
                  href="https://sorami.aljufairi.org"
                  className={linkClass}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  https://sorami.aljufairi.org
                </a>
              </p>
            </div>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">5. Pricing Information</h2>
            <div className="space-y-4 text-foreground/80">
              <div className="space-y-1">
                <p>
                  <strong className="text-foreground">Basic Plan:</strong> $10 USD per month
                </p>
                <p className="pl-4 text-sm">
                  Includes core Japanese learning tools, vocabulary flashcards, kanji practice, grammar quizzes, word builder game, and 10 AI companion sessions per month.
                </p>
              </div>
              <div className="space-y-1">
                <p>
                  <strong className="text-foreground">Pro Plan:</strong> $25 USD per month
                </p>
                <p className="pl-4 text-sm">
                  Includes everything in Basic plan, plus unlimited AI companion sessions and feature request priority.
                </p>
              </div>
              <p className="text-sm">
                <strong className="text-foreground">Note:</strong> All prices are in USD. Subscriptions are billed monthly and will automatically renew unless cancelled.
              </p>
            </div>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">6. Payment Methods</h2>
            <p className="text-foreground/80">We accept the following payment methods:</p>
            <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
              <li>Credit cards (Visa, Mastercard, American Express)</li>
              <li>Debit cards</li>
              <li>All payments are processed securely through Stripe</li>
            </ul>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">7. Service Description</h2>
            <p className="text-foreground/80">
              Sorami is an AI-powered Japanese language learning platform that provides:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
              <li>Interactive vocabulary flashcards and kanji practice</li>
              <li>Grammar quizzes and study sessions</li>
              <li>AI-powered conversation practice with unlimited sessions (Pro plan)</li>
              <li>Progress tracking and analytics</li>
              <li>Word builder game for vocabulary reinforcement</li>
              <li>Spaced repetition system for efficient learning</li>
            </ul>
          </section>

          <section className="space-y-5 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">8. Cancellation and Refund Policy</h2>
            <div className="space-y-2 text-foreground/80">
              <h3 className="text-base font-semibold text-foreground">Cancellation</h3>
              <p>
                You may cancel your subscription at any time through your account settings. Cancellation will take effect at the end of your current billing period. You will continue to have access to Pro features until the end of the paid period.
              </p>
            </div>
            <div className="space-y-2 text-foreground/80">
              <h3 className="text-base font-semibold text-foreground">Refunds</h3>
              <p>
                Refunds are not available for partial subscription periods. If you cancel your subscription, you will not receive a refund for the remaining days in your current billing cycle. However, you will retain access to all Pro features until the end of the period you have already paid for.
              </p>
            </div>
            <div className="space-y-2 text-foreground/80">
              <h3 className="text-base font-semibold text-foreground">Chargebacks and Disputes</h3>
              <p>
                If you have any concerns about your subscription or billing, please contact us at{" "}
                <a href="mailto:support@aljufairi.org" className={linkClass}>
                  support@aljufairi.org
                </a>
                {" "}before initiating a chargeback. We are committed to resolving any issues promptly.
              </p>
            </div>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">9. Terms of Service</h2>
            <p className="text-foreground/80">
              By using Sorami, you agree to our{" "}
              <Link href="/terms" className={linkClass}>
                Terms of Service
              </Link>
              . Please review the terms carefully before using our service.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">10. Privacy Policy</h2>
            <p className="text-foreground/80">
              Your privacy is important to us. Please review our{" "}
              <Link href="/privacy" className={linkClass}>
                Privacy Policy
              </Link>
              {" "}to understand how we collect, use, and protect your information.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">11. Additional Information</h2>
            <p className="text-foreground/80">
              Sorami is a subscription-based software service providing Japanese language learning tools and AI-powered features. All services are delivered digitally through our web platform. No physical goods are sold.
            </p>
            <p className="pt-2 text-sm text-muted-foreground">
              For any questions or concerns regarding this business information, please contact us at{" "}
              <a href="mailto:support@aljufairi.org" className={linkClass}>
                support@aljufairi.org
              </a>
            </p>
          </section>
        </div>
      </div>
    </main>
  )
}
