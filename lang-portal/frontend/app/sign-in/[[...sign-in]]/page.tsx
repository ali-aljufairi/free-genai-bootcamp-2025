"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSignIn } from "@clerk/nextjs";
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
    const router = useRouter();
    const { signIn, setActive, isLoaded } = useSignIn();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isLoaded) return;

        setIsLoading(true);
        try {
            const result = await signIn.create({
                identifier: email,
                password,
            });

            if (result.status === "complete") {
                await setActive({ session: result.createdSessionId });
                router.push("/study");
                toast.success("Welcome back! You're now signed in.");
            } else {
                toast.error("Sign in failed. Please try again.");
            }
        } catch (err: any) {
            toast.error(err?.errors?.[0]?.longMessage || "An error occurred during sign in");
        } finally {
            setIsLoading(false);
        }
    };

    const handleOAuthSignIn = async (strategy: OAuthStrategy) => {
        if (!isLoaded) return;

        try {
            await signIn.authenticateWithRedirect({
                strategy,
                redirectUrl: "/sso-callback",
                redirectUrlComplete: "/study",
            });
        } catch (err: any) {
            toast.error("OAuth sign in failed. Please try again.");
        }
    };

    return (
        <AuthPage>
            <AuthCard>
                <AuthHeader
                    title="Welcome Back"
                    description="Sign in to continue your language learning journey"
                />

                <AuthBody>
                    <OAuthButtons onSelect={handleOAuthSignIn} />

                    <AuthDivider>or sign in with email</AuthDivider>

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
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="h-10 rounded-sm"
                                    required
                                />
                            </div>
                        </div>

                        <Button
                            type="submit"
                            disabled={isLoading}
                            className="h-10 w-full rounded-sm font-medium"
                        >
                            {isLoading ? "Signing in..." : "Sign In"}
                        </Button>
                    </form>
                </AuthBody>

                <AuthFooter>
                    <span>Don't have an account?</span>
                    <Button
                        variant="link"
                        className="h-auto p-0 text-sm font-medium"
                        onClick={() => router.push("/sign-up")}
                    >
                        Sign up
                    </Button>
                </AuthFooter>
            </AuthCard>
        </AuthPage>
    );
}
