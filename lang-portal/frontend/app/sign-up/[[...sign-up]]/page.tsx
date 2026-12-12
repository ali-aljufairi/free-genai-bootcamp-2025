"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSignUp } from "@clerk/nextjs";
import { toast } from "sonner";
import {
    AuthBody,
    AuthCard,
    AuthDivider,
    AuthFieldLabel,
    AuthFooter,
    AuthHeader,
    AuthPage,
    OAuthButtons,
    type OAuthStrategy,
} from "@/components/auth/auth-card";

export default function Page() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [pendingVerification, setPendingVerification] = useState(false);
    const [code, setCode] = useState("");
    const router = useRouter();
    const { signUp, setActive, isLoaded } = useSignUp();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isLoaded) return;

        setIsLoading(true);
        try {
            await signUp.create({
                emailAddress: email,
                password,
            });

            // Send email verification code
            await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
            setPendingVerification(true);
            toast.success("Verification code sent to your email!");
        } catch (err: any) {
            toast.error(err?.errors?.[0]?.longMessage || "An error occurred during sign up");
        } finally {
            setIsLoading(false);
        }
    };

    const handleVerification = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isLoaded) return;

        setIsLoading(true);
        try {
            const result = await signUp.attemptEmailAddressVerification({
                code,
            });

            if (result.status === "complete") {
                await setActive({ session: result.createdSessionId });
                toast.success("Welcome to Sorami! Your account has been created.");

                router.push("/pricing");
            } else {
                toast.error("Verification failed. Please try again.");
                setIsLoading(false);
            }
        } catch (err: any) {
            toast.error(err?.errors?.[0]?.longMessage || "Invalid verification code");
            setIsLoading(false);
        }
    };

    const handleOAuthSignUp = async (strategy: OAuthStrategy) => {
        if (!isLoaded) return;

        try {
            await signUp.authenticateWithRedirect({
                strategy,
                redirectUrl: "/sso-callback",
                redirectUrlComplete: "/pricing",
            });
        } catch (err: any) {
            toast.error("OAuth sign up failed. Please try again.");
        }
    };

    if (pendingVerification) {
        return (
            <AuthPage>
                <AuthCard>
                    <AuthHeader
                        title="Verify Your Email"
                        description={`We sent a verification code to ${email}`}
                    />

                    <AuthBody>
                        <form onSubmit={handleVerification} className="flex flex-col gap-6">
                            <div className="flex flex-col gap-2">
                                <AuthFieldLabel htmlFor="code">Verification Code</AuthFieldLabel>
                                <Input
                                    id="code"
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    placeholder="Enter the 6-digit code"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    className="h-10 rounded-sm text-center text-lg tracking-widest"
                                    required
                                />
                            </div>

                            <Button
                                type="submit"
                                disabled={isLoading}
                                className="h-10 w-full rounded-sm font-medium"
                            >
                                {isLoading ? "Verifying..." : "Verify Email"}
                            </Button>
                        </form>
                    </AuthBody>

                    <AuthFooter>
                        <Button
                            variant="link"
                            className="h-auto p-0 text-sm font-medium"
                            onClick={() => setPendingVerification(false)}
                        >
                            ← Back to sign up
                        </Button>
                    </AuthFooter>
                </AuthCard>
            </AuthPage>
        );
    }

    return (
        <AuthPage>
            <AuthCard>
                <AuthHeader
                    title="Create Account"
                    description="Start your Japanese learning journey today"
                />

                <AuthBody>
                    <OAuthButtons onSelect={handleOAuthSignUp} />

                    <AuthDivider>or sign up with email</AuthDivider>

                    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                        <div className="flex flex-col gap-4">
                            <div className="flex flex-col gap-2">
                                <AuthFieldLabel htmlFor="email">Email</AuthFieldLabel>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="Enter your email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="h-10 rounded-sm"
                                    required
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <AuthFieldLabel htmlFor="password">Password</AuthFieldLabel>
                                <Input
                                    id="password"
                                    type="password"
                                    placeholder="Create a password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="h-10 rounded-sm"
                                    required
                                />
                                <p className="text-xs text-muted-foreground">Must be at least 8 characters</p>
                            </div>
                        </div>

                        {/* Clerk Smart CAPTCHA widget container (required before signUp.create) */}
                        <div
                            id="clerk-captcha"
                            data-cl-theme="auto"
                            data-cl-language="auto"
                            className="clerk-captcha"
                        />

                        <Button
                            type="submit"
                            disabled={isLoading}
                            className="h-10 w-full rounded-sm font-medium"
                        >
                            {isLoading ? "Creating account..." : "Create Account"}
                        </Button>
                    </form>
                </AuthBody>

                <AuthFooter>
                    <span>Already have an account?</span>
                    <Button
                        variant="link"
                        className="h-auto p-0 text-sm font-medium"
                        onClick={() => router.push("/sign-in")}
                    >
                        Sign in
                    </Button>
                </AuthFooter>
            </AuthCard>
        </AuthPage>
    );
}
