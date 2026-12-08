"use client";
import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Mail, ShieldCheck, Globe, ArrowRight } from "lucide-react";
import { useUser } from "@/lib/AuthContext";

export default function SignInModal() {
  const {
    isSignInModalOpen,
    setIsSignInModalOpen,
    handlegooglesignin,
    handleEmailSignIn,
    isLoading,
  } = useUser();

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");

  const onEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    await handleEmailSignIn({ email: email.trim(), name: name.trim() || undefined });
  };

  return (
    <Dialog open={isSignInModalOpen} onOpenChange={setIsSignInModalOpen}>
      <DialogContent className="sm:max-w-md bg-card text-card-foreground border border-border">
        <DialogHeader>
          <div className="flex items-center gap-2 text-red-600 mb-1">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Secure Sign In
            </span>
          </div>
          <DialogTitle className="text-xl font-bold">
            Sign in to YourTube
          </DialogTitle>
          <DialogDescription>
            Your theme adapts automatically to IST time (or your saved preference) and new logins are protected with OTP verification.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <Button
            type="button"
            variant="outline"
            className="w-full h-11 flex items-center justify-center gap-2.5 font-semibold"
            onClick={handlegooglesignin}
            disabled={isLoading}
          >
            <Globe className="w-4 h-4 text-red-600" />
            {isLoading ? "Connecting..." : "Continue with Google"}
          </Button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-border" />
            <span className="mx-3 text-xs uppercase text-muted-foreground">
              or sign in with email
            </span>
            <div className="flex-grow border-t border-border" />
          </div>

          <form onSubmit={onEmailSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="signin-email">Email Address</Label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signin-email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signin-name">Display Name (optional)</Label>
              <Input
                id="signin-name"
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              className="w-full h-10 bg-red-600 hover:bg-red-700 text-white font-semibold"
              disabled={isLoading || !email.trim()}
            >
              {isLoading ? (
                "Checking security context..."
              ) : (
                <span className="flex items-center gap-2">
                  Continue <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
