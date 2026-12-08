"use client";
import React, { useEffect, useState } from "react";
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
import {
  ShieldAlert,
  Mail,
  Smartphone,
  Globe,
  Monitor,
  MapPin,
  Clock,
  CheckCircle2,
  RefreshCw,
  KeyRound,
} from "lucide-react";
import { useUser } from "@/lib/AuthContext";

const REASON_LABELS: Record<string, string> = {
  new_browser: "New Browser",
  new_device: "New Device",
  new_ip: "New IP Address",
  new_city: "Different City",
  new_state: "Different State",
  trust_expired: "Trusted Device Expired",
  untrusted_device: "Unverified Device",
};

export default function OtpVerificationModal() {
  const {
    pendingOtpChallenge,
    verifyOtpChallenge,
    resendOtpChallenge,
    cancelOtpChallenge,
  } = useUser();

  const [otp, setOtp] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [trustDurationDays, setTrustDurationDays] = useState<number>(30);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (pendingOtpChallenge) {
      setOtp("");
      setErrorMsg(null);
      setTrustDevice(true);
      setTrustDurationDays(pendingOtpChallenge.defaultTrustDays || 30);
      setCooldown(30);
    }
  }, [pendingOtpChallenge?.challengeToken]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!pendingOtpChallenge) return null;

  const ctx = pendingOtpChallenge.loginContext || {};
  const availableChannels = pendingOtpChallenge.availableChannels || {};
  const triggerReasons: string[] = pendingOtpChallenge.triggerReasons || [];
  const devPreview = pendingOtpChallenge.devPreview;

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await verifyOtpChallenge({
        otp: otp.trim(),
        trustDevice,
        trustDurationDays,
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Verification failed. Please check your OTP.";
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async (channel?: "email" | "sms") => {
    setIsResending(true);
    setErrorMsg(null);
    try {
      await resendOtpChallenge(channel || pendingOtpChallenge.otpChannel);
      setCooldown(30);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || "Could not resend OTP code."
      );
    } finally {
      setIsResending(false);
    }
  };

  const formattedTime = ctx.loginTimestamp
    ? new Date(ctx.loginTimestamp).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";

  return (
    <Dialog
      open={Boolean(pendingOtpChallenge)}
      onOpenChange={(open) => {
        if (!open) cancelOtpChallenge();
      }}
    >
      <DialogContent className="sm:max-w-lg bg-card text-card-foreground border border-border max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 mb-1">
            <ShieldAlert className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Identity Verification Required
            </span>
          </div>
          <DialogTitle className="text-xl font-bold">
            Verify this sign-in attempt
          </DialogTitle>
          <DialogDescription>
            We detected a sign-in from a new context. Enter the 6-digit OTP sent to{" "}
            <span className="font-semibold text-foreground">
              {pendingOtpChallenge.maskedDestination}
            </span>{" "}
            before accessing your account.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {/* Trigger Reason Badges */}
          {triggerReasons.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {triggerReasons.map((reason) => (
                <span
                  key={reason}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60"
                >
                  {REASON_LABELS[reason] || reason}
                </span>
              ))}
            </div>
          )}

          {/* Recorded Login Context */}
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1.5">
            <div className="font-semibold text-foreground mb-1 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-muted-foreground" />
              Detected Login Information
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
              <div className="flex items-center gap-1.5 truncate">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {ctx.browserName} {ctx.browserVersion ? `v${ctx.browserVersion}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1.5 truncate">
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {ctx.os} {ctx.osVersion} • {ctx.deviceType}
                  {ctx.deviceModel && ctx.deviceModel !== "Unavailable"
                    ? ` (${ctx.deviceModel})`
                    : ""}
                </span>
              </div>
              <div className="flex items-center gap-1.5 truncate">
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono truncate">IP: {ctx.ipAddress}</span>
              </div>
              <div className="flex items-center gap-1.5 truncate">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{formattedTime} IST</span>
              </div>
              <div className="sm:col-span-2 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {ctx.approximateLocation ||
                    [ctx.city, ctx.state, ctx.country].filter(Boolean).join(", ")}
                </span>
              </div>
            </div>
          </div>

          {/* Delivery Channel Switcher */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Verification Channel
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={pendingOtpChallenge.otpChannel === "email" ? "default" : "outline"}
                size="sm"
                className="justify-start gap-2 text-xs"
                disabled={isResending}
                onClick={() => {
                  if (pendingOtpChallenge.otpChannel !== "email") {
                    handleResend("email");
                  }
                }}
              >
                <Mail className="w-3.5 h-3.5" />
                <span className="truncate">{availableChannels.email || "Email"}</span>
              </Button>
              <Button
                type="button"
                variant={pendingOtpChallenge.otpChannel === "sms" ? "default" : "outline"}
                size="sm"
                className="justify-start gap-2 text-xs"
                disabled={isResending || !availableChannels.sms}
                title={
                  availableChannels.sms
                    ? "Send OTP via SMS"
                    : "Add a mobile number in Account Security to enable SMS OTP"
                }
                onClick={() => {
                  if (availableChannels.sms && pendingOtpChallenge.otpChannel !== "sms") {
                    handleResend("sms");
                  }
                }}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="truncate">
                  {availableChannels.sms || "No mobile linked"}
                </span>
              </Button>
            </div>
          </div>

          {/* Simulated / Dev Mode OTP Notice (only rendered when backend runs in non-production without SMTP/SMS keys) */}
          {devPreview?.otp && (
            <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-xs space-y-1">
              <div className="font-semibold text-blue-700 dark:text-blue-300">
                Test / Development Mode OTP Preview
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  Email/SMS provider not configured. Use OTP:
                </span>
                <button
                  type="button"
                  onClick={() => setOtp(devPreview.otp)}
                  className="font-mono font-bold text-sm px-2 py-0.5 rounded bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                  title="Click to auto-fill OTP"
                >
                  {devPreview.otp}
                </button>
              </div>
              {devPreview.etherealUrl && (
                <div>
                  <a
                    href={devPreview.etherealUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-blue-600 dark:text-blue-400"
                  >
                    Open Ethereal Email Preview
                  </a>
                </div>
              )}
            </div>
          )}

          {/* OTP Entry Form */}
          <form onSubmit={handleVerify} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="otp-input">Enter 6-Digit Verification Code</Label>
              <Input
                id="otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ""))}
                className="text-center text-xl tracking-[0.4em] font-mono h-12"
              />
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {errorMsg}
              </p>
            )}

            {/* Trust Device Option */}
            <div className="rounded-lg border border-border p-3 space-y-2">
              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                  className="h-4 w-4 accent-red-600 rounded"
                />
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Mark this browser & device as trusted
                </span>
              </label>

              {trustDevice && (
                <div className="flex items-center justify-between pl-6 text-xs text-muted-foreground">
                  <span>Trust duration:</span>
                  <select
                    value={trustDurationDays}
                    onChange={(e) => setTrustDurationDays(Number(e.target.value))}
                    className="rounded border border-border bg-background text-foreground px-2 py-1 text-xs"
                  >
                    <option value={1}>1 day</option>
                    <option value={7}>7 days</option>
                    <option value={14}>14 days</option>
                    <option value={30}>30 days</option>
                    <option value={60}>60 days</option>
                    <option value={90}>90 days</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isResending || cooldown > 0}
                onClick={() => handleResend()}
                className="text-xs gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResending ? "animate-spin" : ""}`} />
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={cancelOtpChallenge}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-red-600 hover:bg-red-700 text-white font-semibold"
                  disabled={isSubmitting || otp.length < 6}
                >
                  {isSubmitting ? "Verifying..." : "Verify & Sign In"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
