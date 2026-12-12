import type { Metadata } from "next"

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "Privacy Policy for Sorami - Japanese Language Learning Platform",
}

export default function PrivacyPage() {
    return (
        <main className="mx-auto w-full max-w-3xl px-4 py-12 md:py-16">
            <div className="overflow-hidden rounded-sm border bg-card">
                <header className="px-6 py-6 md:px-8">
                    <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
                    <p className="mt-2 text-sm text-muted-foreground">Last updated: {new Date().toLocaleDateString()}</p>
                </header>

                <div className="divide-y divide-border">
                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">1. Introduction</h2>
                        <p className="text-foreground/80">
                            Sorami (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our Japanese language learning platform.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">2. Information We Collect</h2>
                        <div className="space-y-5">
                            <div className="space-y-2">
                                <h3 className="text-base font-semibold">2.1 Personal Information</h3>
                                <p className="text-foreground/80">We collect information that you provide directly to us, including:</p>
                                <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
                                    <li>Account information (email address, username)</li>
                                    <li>Profile information</li>
                                    <li>Payment information (processed through secure third-party payment processors)</li>
                                </ul>
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-base font-semibold">2.2 Usage Data</h3>
                                <p className="text-foreground/80">We automatically collect certain information when you use our Service:</p>
                                <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
                                    <li>Study session data and progress</li>
                                    <li>Learning activity and performance metrics</li>
                                    <li>Device information and browser type</li>
                                    <li>IP address and location data</li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">3. How We Use Your Information</h2>
                        <p className="text-foreground/80">We use the information we collect to:</p>
                        <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
                            <li>Provide, maintain, and improve our Service</li>
                            <li>Process your transactions and manage your account</li>
                            <li>Personalize your learning experience</li>
                            <li>Send you updates, newsletters, and promotional materials (with your consent)</li>
                            <li>Monitor and analyze usage patterns</li>
                            <li>Detect, prevent, and address technical issues</li>
                        </ul>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">4. Data Storage and Security</h2>
                        <p className="text-foreground/80">
                            We implement appropriate technical and organizational security measures to protect your personal information. However, no method of transmission over the Internet or electronic storage is 100% secure, and we cannot guarantee absolute security.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">5. Third-Party Services</h2>
                        <p className="text-foreground/80">We use third-party services that may collect information used to identify you:</p>
                        <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
                            <li><strong className="text-foreground">Authentication:</strong> Clerk (for user authentication and management)</li>
                            <li><strong className="text-foreground">Payments:</strong> Stripe (for processing subscription payments)</li>
                            <li><strong className="text-foreground">Analytics:</strong> Services to help us understand how our Service is used</li>
                            <li><strong className="text-foreground">AI Services:</strong> Third-party AI providers for language learning features</li>
                        </ul>
                        <p className="text-foreground/80">
                            These third parties have their own privacy policies governing the use of your information.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">6. Data Retention</h2>
                        <p className="text-foreground/80">
                            We retain your personal information for as long as necessary to provide our Service and fulfill the purposes outlined in this Privacy Policy, unless a longer retention period is required or permitted by law.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">7. Your Rights</h2>
                        <p className="text-foreground/80">You have the right to:</p>
                        <ul className="list-disc space-y-1.5 pl-5 text-foreground/80">
                            <li>Access and receive a copy of your personal data</li>
                            <li>Rectify inaccurate or incomplete data</li>
                            <li>Request deletion of your personal data</li>
                            <li>Object to processing of your personal data</li>
                            <li>Request restriction of processing</li>
                            <li>Data portability</li>
                            <li>Withdraw consent at any time</li>
                        </ul>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">8. Cookies and Tracking Technologies</h2>
                        <p className="text-foreground/80">
                            We use cookies and similar tracking technologies to track activity on our Service and hold certain information. You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">9. Children&apos;s Privacy</h2>
                        <p className="text-foreground/80">
                            Our Service is not intended for children under the age of 13. We do not knowingly collect personal information from children under 13. If you are a parent or guardian and believe your child has provided us with personal information, please contact us.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">10. International Data Transfers</h2>
                        <p className="text-foreground/80">
                            Your information may be transferred to and maintained on computers located outside of your state, province, country, or other governmental jurisdiction where data protection laws may differ from those in your jurisdiction.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">11. Changes to This Privacy Policy</h2>
                        <p className="text-foreground/80">
                            We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page and updating the &quot;Last updated&quot; date.
                        </p>
                    </section>

                    <section className="space-y-3 px-6 py-6 md:px-8">
                        <h2 className="text-lg font-semibold">12. Contact Us</h2>
                        <p className="text-foreground/80">
                            If you have any questions about this Privacy Policy, please contact us through our support channels.
                        </p>
                    </section>
                </div>
            </div>
        </main>
    )
}
