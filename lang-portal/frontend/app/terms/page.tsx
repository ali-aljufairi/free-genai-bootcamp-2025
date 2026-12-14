import { PublicDocument } from "@/components/pricing/public-document"
import { publicMetadata } from "@/components/pricing/public-metadata"

const title = "Terms of Service"

export const metadata = publicMetadata(
  "/terms",
  title,
  "Read the terms for using Sorami, including account responsibilities, subscriptions, billing, cancellations and Japan’s commercial disclosures.",
)

const sections = [
  {
    id: "acceptance-of-terms",
    title: "Acceptance of Terms",
    body: (
      <p>
        By accessing and using Sorami (&quot;the Service&quot;), you accept and agree to be bound by the terms
        and provision of this agreement.
      </p>
    ),
  },
  {
    id: "youtube",
    title: "YouTube practice",
    body: (
      <p>
        Using the YouTube features in Sorami also means you agree to the{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>. Use subtitle files and study
        material you have permission to use.
      </p>
    ),
  },
  {
    id: "use-license",
    title: "Use License",
    body: (
      <>
        <p>
          Permission is granted to temporarily use Sorami for personal, non-commercial transitory viewing
          only. This is the grant of a license, not a transfer of title, and under this license you may not:
        </p>
        <ul>
          <li>Modify or copy the materials</li>
          <li>Use the materials for any commercial purpose or for any public display</li>
          <li>Attempt to reverse engineer any software contained on Sorami</li>
          <li>Remove any copyright or other proprietary notations from the materials</li>
        </ul>
      </>
    ),
  },
  {
    id: "user-accounts",
    title: "User Accounts",
    body: (
      <p>
        You are responsible for maintaining the confidentiality of your account and password. You agree to
        accept responsibility for all activities that occur under your account.
      </p>
    ),
  },
  {
    id: "subscription-and-payment",
    title: "Subscription and Payment",
    body: (
      <>
        <p>
          Sorami offers both free trial and paid subscription plans. By subscribing to any paid plan, you
          agree to:
        </p>
        <ul>
          <li>Pay all fees associated with your subscription</li>
          <li>Automatic renewal of your subscription unless cancelled</li>
          <li>No refunds for partial subscription periods</li>
        </ul>
      </>
    ),
  },
  {
    id: "content-and-intellectual-property",
    title: "Content and Intellectual Property",
    body: (
      <p>
        All content, features, and functionality of Sorami are owned by Sorami and are protected by
        international copyright, trademark, and other intellectual property laws.
      </p>
    ),
  },
  {
    id: "user-content",
    title: "User Content",
    body: (
      <p>
        You retain ownership of any content you submit to Sorami. By submitting content, you grant Sorami a
        worldwide, non-exclusive, royalty-free license to use, reproduce, and distribute your content for the
        purpose of providing and improving the Service.
      </p>
    ),
  },
  {
    id: "prohibited-uses",
    title: "Prohibited Uses",
    body: (
      <>
        <p>You may not use Sorami:</p>
        <ul>
          <li>In any way that violates any applicable law or regulation</li>
          <li>To transmit any malicious code or viruses</li>
          <li>To attempt to gain unauthorized access to the Service</li>
          <li>To interfere with or disrupt the Service</li>
        </ul>
      </>
    ),
  },
  {
    id: "disclaimer",
    title: "Disclaimer",
    body: (
      <p>
        The materials on Sorami are provided on an &apos;as is&apos; basis. Sorami makes no warranties,
        expressed or implied, and hereby disclaims and negates all other warranties including, without
        limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or
        non-infringement of intellectual property or other violation of rights.
      </p>
    ),
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of Liability",
    body: (
      <p>
        In no event shall Sorami or its suppliers be liable for any damages (including, without limitation,
        damages for loss of data or profit, or due to business interruption) arising out of the use or
        inability to use the materials on Sorami.
      </p>
    ),
  },
  {
    id: "changes-to-terms",
    title: "Changes to Terms",
    body: (
      <p>
        Sorami may revise these terms of service at any time without notice. By using this Service, you are
        agreeing to be bound by the then current version of these terms of service.
      </p>
    ),
  },
  {
    id: "contact-information",
    title: "Contact Information",
    body: (
      <p>
        If you have any questions about these Terms of Service, please contact us through our support
        channels.
      </p>
    ),
  },
  {
    id: "commercial-transactions-act",
    title: "Specified Commercial Transactions Act (特定商取引法)",
    body: (
      <>
        <p>
          In accordance with Japan&apos;s Specified Commercial Transactions Act, the following information is
          provided:
        </p>
        <div>
          <div>
            <h3>Business Information</h3>
            <ul>
              <li>
                <strong>Business Name:</strong> Sorami
              </li>
              <li>
                <strong>Representative:</strong> Ali Aljufairi
              </li>
              <li>
                <strong>Contact Email:</strong>{" "}
                <a href="mailto:support@aljufairi.org">support@aljufairi.org</a>
              </li>
              <li>
                <strong>Contact Phone:</strong> <a href="tel:07069849009">07069849009</a>
              </li>
              <li>
                <strong>Business Address:</strong> Available upon request. Please contact us at{" "}
                <a href="mailto:support@aljufairi.org">support@aljufairi.org</a> and we will provide our
                business address promptly.
              </li>
            </ul>
          </div>
          <div>
            <h3>Payment Methods</h3>
            <p>We accept the following payment methods:</p>
            <ul>
              <li>Credit card payments processed through Clerk billing with Stripe integration</li>
              <li>Subscription-based service plans</li>
            </ul>
          </div>
          <div>
            <h3>Refund and Cancellation Policy</h3>
            <p>
              As stated in Section 4 of these Terms of Service, we do not provide refunds for partial
              subscription periods. Subscriptions automatically renew unless cancelled. You may cancel your
              subscription at any time through your account settings.
            </p>
            <p>
              <strong>Cancellation:</strong> If you cancel your subscription, it will remain active and you
              will retain full access to all subscription features until the end of your current contract
              period (billing cycle). Cancellation will take effect at the end of your current billing period,
              and your subscription will not renew automatically.
            </p>
            <p>
              Note: We do not offer a cooling-off period. Once a subscription is activated, it will remain
              active until the end of the paid contract period, even if cancelled.
            </p>
          </div>
          <div>
            <h3>Complaint Handling</h3>
            <p>
              For any complaints, inquiries, or disputes regarding transactions, please contact us at{" "}
              <a href="mailto:support@aljufairi.org">support@aljufairi.org</a>. We will respond to your
              inquiry promptly and work to resolve any issues in accordance with applicable laws and
              regulations.
            </p>
          </div>
        </div>
      </>
    ),
  },
]

export default function TermsPage() {
  return <PublicDocument title={title} updated="2026-12-15" sections={sections} />
}
