/**
 * Clerk appearance for Sorami's auth screens, built on theme tokens
 * (see styles/globals.css). Element classes use token utilities such as
 * `bg-card` and `text-foreground`, so light and dark mode both follow the app theme.
 *
 * Used by AuthDialog. The captcha settings are carried over unchanged from
 * /lib/clerk-appearance.ts, because they control Clerk's bot protection.
 */
import { clerkAppearance } from "@/lib/clerk-appearance";

export const authAppearance = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full",
    card: "w-full overflow-hidden rounded-md border border-border bg-card text-card-foreground shadow-none",
    header: "items-start border-b border-border px-6 py-6 text-left",
    headerTitle: "text-left text-xl font-semibold tracking-tight text-foreground",
    headerSubtitle: "text-left text-sm text-muted-foreground",
    main: "flex w-full flex-col gap-6 px-6 py-6",
    socialButtonsBlockButton:
      "h-10 rounded-sm border border-border bg-transparent font-medium text-foreground shadow-none hover:bg-muted",
    socialButtonsBlockButtonText: "text-sm font-medium text-foreground",
    dividerRow: "my-0",
    dividerLine: "bg-border",
    dividerText: "text-xs text-muted-foreground",
    formFieldLabel: "text-sm font-medium text-foreground",
    formFieldInput:
      "h-10 rounded-sm border-input bg-background text-sm text-foreground shadow-none",
    formFieldErrorText: "text-xs text-destructive",
    formButtonPrimary:
      "h-10 rounded-sm bg-primary text-sm font-medium text-primary-foreground shadow-none hover:bg-primary/90",
    otpCodeFieldInput: "h-10 rounded-sm border-input bg-background text-sm text-foreground",
    identityPreview: "rounded-sm border border-border bg-background",
    identityPreviewText: "text-sm text-foreground",
    identityPreviewEditButton: "text-primary hover:underline",
    footer: "border-t border-border bg-transparent px-6 py-4",
    footerAction: "justify-center gap-2 text-sm",
    footerActionText: "text-sm text-muted-foreground",
    footerActionLink: "text-sm font-medium text-primary hover:underline",
    formResendCodeLink: "text-primary hover:underline",
  },
  layout: {
    socialButtonsPlacement: "top" as const,
    showOptionalFields: false,
    shimmer: false,
  },
  variables: {
    colorPrimary: "#2563eb",
    colorTextOnPrimaryBackground: "#ffffff",
    colorDanger: "#dc2626",
    borderRadius: "0.25rem",
    fontSize: "0.875rem",
    spacingUnit: "0.75rem",
  },
  captcha: clerkAppearance.captcha,
} as const;

export default authAppearance;
