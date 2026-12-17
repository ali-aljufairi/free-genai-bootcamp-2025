import { PublicDocument } from "@/components/pricing/public-document"
import { publicMetadata } from "@/components/pricing/public-metadata"

const title = "Privacy Policy"

export const metadata = publicMetadata(
  "/privacy",
  title,
  "Learn what information Sorami collects during Japanese study, how we use and store it, and how to exercise your privacy rights.",
)

const sections = [
  {
    id: "introduction",
    title: "Introduction",
    body: (
      <p>
        Sorami (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is committed to protecting your privacy.
        This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you
        use our Japanese language learning platform.
      </p>
    ),
  },
  {
    id: "information-we-collect",
    title: "Information We Collect",
    body: (
      <div>
        <div>
          <h3>2.1 Personal Information</h3>
          <p>We collect information that you provide directly to us, including:</p>
          <ul>
            <li>Account information (email address, username)</li>
            <li>Profile information</li>
            <li>Payment information (processed through secure third-party payment processors)</li>
          </ul>
        </div>
        <div>
          <h3>2.2 Usage Data</h3>
          <p>We automatically collect certain information when you use our Service:</p>
          <ul>
            <li>Study session data and progress</li>
            <li>Learning activity and performance metrics</li>
            <li>Device information and browser type</li>
            <li>IP address and location data</li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    id: "how-we-use-your-information",
    title: "How We Use Your Information",
    body: (
      <>
        <p>We use the information we collect to:</p>
        <ul>
          <li>Provide, maintain, and improve our Service</li>
          <li>Process your transactions and manage your account</li>
          <li>Personalize your learning experience</li>
          <li>Send you updates, newsletters, and promotional materials (with your consent)</li>
          <li>Monitor and analyze usage patterns</li>
          <li>Detect, prevent, and address technical issues</li>
        </ul>
      </>
    ),
  },
  {
    id: "data-storage-and-security",
    title: "Data Storage and Security",
    body: (
      <p>
        We implement appropriate technical and organizational security measures to protect your personal
        information. However, no method of transmission over the Internet or electronic storage is 100%
        secure, and we cannot guarantee absolute security.
      </p>
    ),
  },
  {
    id: "third-party-services",
    title: "Third-Party Services",
    body: (
      <>
        <p>We use third-party services that may collect information used to identify you:</p>
        <ul>
          <li>
            <strong>Authentication:</strong> Clerk (for user authentication and management)
          </li>
          <li>
            <strong>Payments:</strong> Stripe (for processing subscription payments)
          </li>
          <li>
            <strong>Analytics:</strong> Services to help us understand how our Service is used
          </li>
          <li>
            <strong>AI Services:</strong> Third-party AI providers for language learning features
          </li>
        </ul>
        <p>
          When you send a question to Ask Mochi, Sorami shares it with OpenAI along with recent conversation,
          the page name, navigation layout, pinned and recently opened activities, JLPT level, daily review
          goal, language and translation preferences. You choose whether to include the current exercise.
          Mochi can look up dictionary entries, grammar, matching saved words, study progress, due reviews,
          recent scores and recently studied grammar to answer you. Mochi cannot change your progress. The
          page finder runs locally.
        </p>
        <p>
          Learning history shows saved activity totals for 30 days and up to five recently practiced
          dictionary entries with repeated mistakes. When you turn on summary sharing in Today → Learning
          history, your next questions on this browser include these totals and terms for Ask Mochi (OpenAI)
          and Chat tutor (Groq). The summary excludes conversations, transcripts, titles and media. You can
          stop sharing it at any time without deleting your progress.
        </p>
        <p>
          If you turn on Natural pronunciation in Learning preferences, Sorami sends the Japanese text you
          play to OpenAI to generate speech when a saved recording isn’t available. Sorami may keep that audio
          in server memory for up to five minutes for replay by your account. You can turn off this option on
          each device.
        </p>
        <p>
          Recordings you make in Grammar’s Shadowing mode stay in your browser. Changing the sentence or
          leaving the exercise discards the recording. Passage highlights are saved in this browser for your
          account.
        </p>
        <p>
          When you link Jellyfin, Sorami stores selected lines, titles, timings, clip links and quiz progress.
          Your device plays clips directly from Jellyfin. Private transcription processes audio on the
          Jellyfin host. If you and the server administrator enable cloud transcription, Sorami sends short
          audio samples to Groq to recognize Japanese speech. You can turn off cloud transcription for each
          server in Study → Clips.
        </p>
        <p>
          Sorami uses YouTube API Services to look up public playlists, channels and videos. Your search terms
          and the identifiers you choose go to YouTube. Opening a video loads the YouTube player on your
          device. Sorami reads subtitle files on your device and stores only the moments you choose to save,
          including their text, timing and video ID. You can remove them in Study → Clips. See the{" "}
          <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.
        </p>
        <p>These third parties have their own privacy policies governing the use of your information.</p>
      </>
    ),
  },
  {
    id: "data-retention",
    title: "Data Retention",
    body: (
      <p>
        We retain your personal information for as long as necessary to provide our Service and fulfill the
        purposes outlined in this Privacy Policy, unless a longer retention period is required or permitted by
        law.
      </p>
    ),
  },
  {
    id: "your-rights",
    title: "Your Rights",
    body: (
      <>
        <p>You have the right to:</p>
        <ul>
          <li>Access and receive a copy of your personal data</li>
          <li>Rectify inaccurate or incomplete data</li>
          <li>Request deletion of your personal data</li>
          <li>Object to processing of your personal data</li>
          <li>Request restriction of processing</li>
          <li>Data portability</li>
          <li>Withdraw consent at any time</li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies-and-tracking-technologies",
    title: "Cookies and Tracking Technologies",
    body: (
      <p>
        We use cookies and similar tracking technologies to track activity on our Service and hold certain
        information. You can instruct your browser to refuse all cookies or to indicate when a cookie is being
        sent.
      </p>
    ),
  },
  {
    id: "childrens-privacy",
    title: "Children's Privacy",
    body: (
      <p>
        Our Service is not intended for children under the age of 13. We do not knowingly collect personal
        information from children under 13. If you are a parent or guardian and believe your child has
        provided us with personal information, please contact us.
      </p>
    ),
  },
  {
    id: "international-data-transfers",
    title: "International Data Transfers",
    body: (
      <p>
        Your information may be transferred to and maintained on computers located outside of your state,
        province, country, or other governmental jurisdiction where data protection laws may differ from those
        in your jurisdiction.
      </p>
    ),
  },
  {
    id: "changes-to-this-privacy-policy",
    title: "Changes to This Privacy Policy",
    body: (
      <p>
        We may update our Privacy Policy from time to time. We will notify you of any changes by posting the
        new Privacy Policy on this page and updating the &quot;Last updated&quot; date.
      </p>
    ),
  },
  {
    id: "contact-us",
    title: "Contact Us",
    body: (
      <p>
        If you have any questions about this Privacy Policy, please contact us through our support channels.
      </p>
    ),
  },
]

export default function PrivacyPage() {
  return <PublicDocument title={title} updated="2026-12-15" sections={sections} />
}
