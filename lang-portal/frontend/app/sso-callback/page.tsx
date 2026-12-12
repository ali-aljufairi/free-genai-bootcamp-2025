"use client";

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";
import { AuthBody, AuthCard, AuthHeader, AuthPage } from "@/components/auth/auth-card";

export default function SSOCallbackPage() {
    return (
        <AuthPage>
            <AuthCard>
                <AuthHeader
                    title="Signing you in"
                    description="This only takes a moment."
                />
                <AuthBody className="min-h-24">
                    <AuthenticateWithRedirectCallback
                        signInForceRedirectUrl="/study"
                        signUpForceRedirectUrl="/pricing"
                    />
                    {/* Required for sign-up flows with bot protection */}
                    <div id="clerk-captcha" />
                </AuthBody>
            </AuthCard>
        </AuthPage>
    );
}
