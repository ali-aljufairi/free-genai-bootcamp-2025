import type { ClerkProvider } from "@clerk/nextjs"
import type { ComponentProps } from "react"

export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorNeutral: "var(--foreground)",
    colorForeground: "var(--foreground)",
    colorBackground: "var(--background)",
    colorMuted: "var(--muted)",
    colorMutedForeground: "var(--muted-foreground)",
    colorBorder: "var(--border)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorRing: "var(--primary)",
    colorSuccess: "var(--success)",
    colorDanger: "var(--destructive)",
    colorShadow: "transparent",
    fontFamily: "inherit",
    fontFamilyButtons: "inherit",
    fontSize: "0.9375rem",
    borderRadius: "2px",
  },
  elements: {
    cardBox: { border: "1px solid var(--border)", boxShadow: "none" },
    card: { boxShadow: "none" },
    headerTitle: { fontWeight: 680, letterSpacing: "-0.035em" },
    formFieldInput: {
      border: "1px solid var(--border)",
      boxShadow: "none",
      minHeight: "2.85rem",
      fontSize: "1rem",
    },
    formButtonPrimary: {
      backgroundImage: "none",
      boxShadow: "none",
      fontWeight: 650,
      minHeight: "2.85rem",
      "&::after": { background: "none", boxShadow: "none" },
    },
    footer: { background: "var(--background)" },
    userButtonPopoverCard: { border: "1px solid var(--border)", boxShadow: "none" },
    drawerContent: { background: "var(--background)", color: "var(--foreground)" },
  },
  layout: {
    logoPlacement: "none",
    socialButtonsPlacement: "top",
    socialButtonsVariant: "blockButton",
    showOptionalFields: false,
  },
  captcha: { theme: "auto", size: "flexible" },
} as const satisfies ComponentProps<typeof ClerkProvider>["appearance"]
