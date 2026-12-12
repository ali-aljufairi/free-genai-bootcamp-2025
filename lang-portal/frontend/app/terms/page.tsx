import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for Sorami - Japanese Language Learning Platform",
}

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 md:py-16">
      <div className="overflow-hidden rounded-sm border bg-card">
        <header className="px-6 py-6 md:px-8">
          <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: {new Date().toLocaleDateString()}</p>
        </header>

        <div className="divide-y divide-border">
          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">1. Acceptance of Terms</h2>
            <p className="text-foreground/80">
              By accessing and using Sorami (&quot;the Service&quot;), you accept and agree to be bound by the terms and provision of this agreement.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">2. Use License</h2>
            <p className="text-foreground/80">
              Permission is granted to temporarily use Sorami for personal, non-commercial transitory viewing only. This is the grant of a license, not a transfer of title, and under this license you may not:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
              <li>Modify or copy the materials</li>
              <li>Use the materials for any commercial purpose or for any public display</li>
              <li>Attempt to reverse engineer any software contained on Sorami</li>
              <li>Remove any copyright or other proprietary notations from the materials</li>
            </ul>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">3. User Accounts</h2>
            <p className="text-foreground/80">
              You are responsible for maintaining the confidentiality of your account and password. You agree to accept responsibility for all activities that occur under your account.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">4. Subscription and Payment</h2>
            <p className="text-foreground/80">
              Sorami offers both free trial and paid subscription plans. By subscribing to any paid plan, you agree to:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
              <li>Pay all fees associated with your subscription</li>
              <li>Automatic renewal of your subscription unless cancelled</li>
              <li>No refunds for partial subscription periods</li>
            </ul>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">5. Content and Intellectual Property</h2>
            <p className="text-foreground/80">
              All content, features, and functionality of Sorami are owned by Sorami and are protected by international copyright, trademark, and other intellectual property laws.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">6. User Content</h2>
            <p className="text-foreground/80">
              You retain ownership of any content you submit to Sorami. By submitting content, you grant Sorami a worldwide, non-exclusive, royalty-free license to use, reproduce, and distribute your content for the purpose of providing and improving the Service.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">7. Prohibited Uses</h2>
            <p className="text-foreground/80">
              You may not use Sorami:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
              <li>In any way that violates any applicable law or regulation</li>
              <li>To transmit any malicious code or viruses</li>
              <li>To attempt to gain unauthorized access to the Service</li>
              <li>To interfere with or disrupt the Service</li>
            </ul>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">8. Disclaimer</h2>
            <p className="text-foreground/80">
              The materials on Sorami are provided on an &apos;as is&apos; basis. Sorami makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">9. Limitation of Liability</h2>
            <p className="text-foreground/80">
              In no event shall Sorami or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on Sorami.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">10. Changes to Terms</h2>
            <p className="text-foreground/80">
              Sorami may revise these terms of service at any time without notice. By using this Service, you are agreeing to be bound by the then current version of these terms of service.
            </p>
          </section>

          <section className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">11. Contact Information</h2>
            <p className="text-foreground/80">
              If you have any questions about these Terms of Service, please contact us through our support channels.
            </p>
          </section>

          <section id="commercial-transactions-act" className="space-y-3 px-6 py-6 md:px-8">
            <h2 className="text-lg font-semibold">12. Specified Commercial Transactions Act (特定商取引法)</h2>
            <p className="text-foreground/80">
              In accordance with Japan&apos;s Specified Commercial Transactions Act, the following information is provided:
            </p>
            <div className="space-y-5 text-foreground/80">
              <div className="space-y-2">
                <h3 className="text-base font-semibold">Business Information</h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li><strong className="text-foreground">Business Name:</strong> Sorami</li>
                  <li><strong className="text-foreground">Representative:</strong> Ali Aljufairi</li>
                  <li><strong className="text-foreground">Contact Email:</strong> support@aljufairi.org</li>
                  <li><strong className="text-foreground">Contact Phone:</strong> 07069849009</li>
                  <li><strong className="text-foreground">Business Address:</strong> Available upon request. Please contact us at support@aljufairi.org and we will provide our business address promptly.</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-semibold">Payment Methods</h3>
                <p>We accept the following payment methods:</p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>Credit card payments processed through Clerk billing with Stripe integration</li>
                  <li>Subscription-based service plans</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-semibold">Refund and Cancellation Policy</h3>
                <p>
                  As stated in Section 4 of these Terms of Service, we do not provide refunds for partial subscription periods.
                  Subscriptions automatically renew unless cancelled. You may cancel your subscription at any time through your account settings.
                </p>
                <p>
                  <strong className="text-foreground">Cancellation:</strong> If you cancel your subscription, it will remain active and you will retain full access
                  to all subscription features until the end of your current contract period (billing cycle). Cancellation will take
                  effect at the end of your current billing period, and your subscription will not renew automatically.
                </p>
                <p className="text-sm italic">
                  Note: We do not offer a cooling-off period. Once a subscription is activated, it will remain active until the
                  end of the paid contract period, even if cancelled.
                </p>
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-semibold">Complaint Handling</h3>
                <p>
                  For any complaints, inquiries, or disputes regarding transactions, please contact us at support@aljufairi.org.
                  We will respond to your inquiry promptly and work to resolve any issues in accordance with applicable laws and regulations.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
