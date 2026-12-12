"use client";
import { Dialog, DialogContent, DialogClose, DialogTitle } from "@/components/ui/dialog";
import { SignIn, SignUp } from "@clerk/nextjs";
import { X } from "lucide-react";
import { authAppearance } from "@/components/auth/appearance";

type Mode = "sign-in" | "sign-up";

export interface AuthDialogProps {
  mode: Mode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AuthDialog({ mode, open, onOpenChange }: AuthDialogProps) {
  const appearance = authAppearance;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-full w-full max-w-none items-center justify-center rounded-none border-0 bg-background p-4 shadow-none duration-0 animate-none data-[state=open]:!animate-none data-[state=closed]:!animate-none sm:p-8"
        overlayClassName="bg-background/80 duration-0 animate-none"
        hideClose
      >
        <DialogTitle className="sr-only">
          {mode === "sign-in" ? "Sign in to Sorami" : "Sign up for Sorami"}
        </DialogTitle>
        <div className="relative w-full max-w-sm">
          {mode === "sign-in" ? (
            <SignIn
              appearance={appearance}
              signUpUrl="/sign-up"
              fallbackRedirectUrl="/study"
            />
          ) : (
            <SignUp
              appearance={appearance}
              signInUrl="/sign-in"
              fallbackRedirectUrl="/study"
            />
          )}
          <DialogClose className="absolute right-2 top-2 z-50 inline-flex h-9 w-9 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default AuthDialog;
