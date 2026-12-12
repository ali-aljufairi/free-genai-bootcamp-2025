import Link from "next/link"
import { PublicDocument } from "@/components/pricing/public-document"
import { publicMetadata } from "@/components/pricing/public-metadata"

const title = "Business Information"

export const metadata = publicMetadata(
  "/business-info",
  title,
  "Find Sorami’s business details, pricing, payment methods, cancellation and refund policies under Japan’s Specified Commercial Transactions Act.",
)

const sections = [
  {
    id: "business-name",
    title: "Business Name",
    body: <p>Sorami (空見)</p>,
  },
  {
    id: "business-operator",
    title: "Business Operator",
    body: <p>Ali Aljufairi</p>,
  },
  {
    id: "business-address",
    title: "Business Address",
    body: (
      <p>
        To request our business address, contact{" "}
        <a href="mailto:support@aljufairi.org">support@aljufairi.org</a>.
      </p>
    ),
  },
  {
    id: "contact-information",
    title: "Contact Information",
    body: (
      <div>
        <p>
          <strong>Email:</strong> <a href="mailto:support@aljufairi.org">support@aljufairi.org</a>
        </p>
        <p>
          <strong>Website:</strong>{" "}
          <a href="https://sorami.aljufairi.org" target="_blank" rel="noopener noreferrer">
            https://sorami.aljufairi.org
          </a>
        </p>
      </div>
    ),
  },
  {
    id: "pricing-information",
    title: "Pricing Information",
    body: (
      <div>
        <div>
          <p>
            <strong>Basic Plan:</strong> $10 USD per month
          </p>
          <p>
            Includes core Japanese learning tools, vocabulary flashcards, kanji practice, grammar quizzes,
            word builder game, and 10 AI companion sessions per month.
          </p>
        </div>
        <div>
          <p>
            <strong>Pro Plan:</strong> $25 USD per month
          </p>
          <p>
            Includes everything in Basic plan, plus unlimited AI companion sessions and feature request
            priority.
          </p>
        </div>
        <p>
          <strong>Note:</strong> All prices are in USD. Subscriptions are billed monthly and will
          automatically renew unless cancelled.
        </p>
      </div>
    ),
  },
  {
    id: "payment-methods",
    title: "Payment Methods",
    body: (
      <>
        <p>We accept the following payment methods:</p>
        <ul>
          <li>Credit cards (Visa, Mastercard, American Express)</li>
          <li>Debit cards</li>
          <li>All payments are processed securely through Stripe</li>
        </ul>
      </>
    ),
  },
  {
    id: "service-description",
    title: "Service Description",
    body: (
      <>
        <p>Sorami is an AI-powered Japanese language learning platform that provides:</p>
        <ul>
          <li>Interactive vocabulary flashcards and kanji practice</li>
          <li>Grammar quizzes and study sessions</li>
          <li>AI-powered conversation practice with unlimited sessions (Pro plan)</li>
          <li>Progress tracking and analytics</li>
          <li>Word builder game for vocabulary reinforcement</li>
          <li>Spaced repetition system for efficient learning</li>
        </ul>
      </>
    ),
  },
  {
    id: "cancellation-and-refund-policy",
    title: "Cancellation and Refund Policy",
    body: (
      <div>
        <div>
          <h3>Cancellation</h3>
          <p>
            You may cancel your subscription at any time through your account settings. Cancellation will take
            effect at the end of your current billing period. You will continue to have access to Pro features
            until the end of the paid period.
          </p>
        </div>
        <div>
          <h3>Refunds</h3>
          <p>
            Refunds are not available for partial subscription periods. If you cancel your subscription, you
            will not receive a refund for the remaining days in your current billing cycle. However, you will
            retain access to all Pro features until the end of the period you have already paid for.
          </p>
        </div>
        <div>
          <h3>Chargebacks and Disputes</h3>
          <p>
            If you have any concerns about your subscription or billing, please contact us at{" "}
            <a href="mailto:support@aljufairi.org">support@aljufairi.org</a> before initiating a chargeback.
            We are committed to resolving any issues promptly.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: "terms-of-service",
    title: "Terms of Service",
    body: (
      <p>
        By using Sorami, you agree to our <Link href="/terms">Terms of Service</Link>. Please review the terms
        carefully before using our service.
      </p>
    ),
  },
  {
    id: "privacy-policy",
    title: "Privacy Policy",
    body: (
      <p>
        Your privacy is important to us. Please review our <Link href="/privacy">Privacy Policy</Link> to
        understand how we collect, use, and protect your information.
      </p>
    ),
  },
  {
    id: "additional-information",
    title: "Additional Information",
    body: (
      <p>
        Sorami is a subscription-based software service providing Japanese language learning tools and
        AI-powered features. All services are delivered digitally through our web platform. No physical goods
        are sold.
      </p>
    ),
  },
]

export default function BusinessInfoPage() {
  return (
    <PublicDocument
      title={title}
      subtitle={
        <>
          <span lang="ja">特定商取引法に基づく表記</span> (Specified Commercial Transactions Act)
        </>
      }
      updated="2026-12-12"
      sections={sections}
    >
      <p>
        For any questions or concerns regarding this business information, please contact us at{" "}
        <a href="mailto:support@aljufairi.org">support@aljufairi.org</a>
      </p>
    </PublicDocument>
  )
}
