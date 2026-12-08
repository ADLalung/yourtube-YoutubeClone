"use client";
import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Sun,
  Moon,
  Clock,
  Smartphone,
  Laptop,
  Tablet,
  Monitor,
  Globe,
  MapPin,
  KeyRound,
  LogOut,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Mail,
  Save,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser } from "@/lib/AuthContext";
import { useTheme } from "next-themes";
import axiosInstance from "@/lib/axiosinstance";
import { formatISTTime, getAdaptiveThemeForIST } from "@/lib/deviceClient";
import { toast } from "sonner";

const TRIGGER_LABELS: Record<string, string> = {
  new_browser: "New Browser",
  new_device: "New Device",
  new_ip: "New IP Address",
  new_city: "Different City",
  new_state: "Different State",
  trust_expired: "Trust Expired",
  untrusted_device: "Untrusted Device",
};

const STATUS_BADGES: Record<string, { label: string; className: string }> = {
  success: {
    label: "Active / Verified",
    className:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
  },
  signed_out: {
    label: "Signed Out",
    className:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700",
  },
  revoked: {
    label: "Revoked",
    className:
      "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300 dark:border-orange-800",
  },
  otp_pending: {
    label: "OTP Pending",
    className:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800",
  },
  otp_failed: {
    label: "OTP Failed",
    className:
      "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-300 dark:border-red-800",
  },
  blocked: {
    label: "Blocked",
    className:
      "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-300 dark:border-red-800",
  },
};

function DeviceIcon({ type }: { type?: string }) {
  if (type === "Mobile") return <Smartphone className="w-4 h-4 shrink-0" />;
  if (type === "Tablet") return <Tablet className="w-4 h-4 shrink-0" />;
  return <Laptop className="w-4 h-4 shrink-0" />;
}

function formatISTDateTime(val?: string | Date) {
  if (!val) return "—";
  try {
    return (
      new Date(val).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }) + " IST"
    );
  } catch {
    return String(val);
  }
}

export default function AccountSecurityPage() {
  const { user, logout, updateUserTheme, refreshUser, setIsSignInModalOpen } = useUser();
  const { setTheme } = useTheme();

  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [historyFilter, setHistoryFilter] = useState<
    "all" | "success" | "failed" | "pending"
  >("all");

  const [phoneNumber, setPhoneNumber] = useState("");
  const [trustDays, setTrustDays] = useState<number>(30);
  const [savingSettings, setSavingSettings] = useState(false);
  const [istTimeStr, setIstTimeStr] = useState("");

  useEffect(() => {
    setIstTimeStr(formatISTTime());
    const id = setInterval(() => setIstTimeStr(formatISTTime()), 30000);
    return () => clearInterval(id);
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const { data } = await axiosInstance.get("/user/security/overview");
      setOverview(data);
      setPhoneNumber(data?.user?.phoneNumber || "");
      setTrustDays(data?.user?.trustedDeviceDurationDays || 30);
    } catch (err: any) {
      console.error("Failed to load security overview:", err);
      toast.error(
        err?.response?.data?.message || "Failed to load security overview"
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleThemeSelect = async (mode: "light" | "dark" | "auto") => {
    if (mode === "auto") {
      const autoTheme = getAdaptiveThemeForIST();
      setTheme(autoTheme);
      const updated = await updateUserTheme(autoTheme, "auto");
      if (updated) {
        toast.success(
          `Theme set to Auto (IST Time-Based: currently ${autoTheme} mode)`
        );
        loadOverview();
      }
    } else {
      setTheme(mode);
      const updated = await updateUserTheme(mode, "manual");
      if (updated) {
        toast.success(
          `Saved ${mode} theme to your profile (persists across sessions & devices)`
        );
        loadOverview();
      }
    }
  };

  const handleSaveSecuritySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await axiosInstance.patch("/user/security/settings", {
        phoneNumber,
        trustedDeviceDurationDays: Number(trustDays),
      });
      await refreshUser();
      await loadOverview();
      toast.success("Security preferences saved.");
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Could not save security settings"
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRevokeSession = async (sessionId: string, isCurrent: boolean) => {
    try {
      await axiosInstance.post(`/user/security/sessions/${sessionId}/revoke`);
      if (isCurrent) {
        toast.info("Current session signed out.");
        await logout({ skipApi: true });
        return;
      }
      toast.success("Session revoked.");
      loadOverview();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to revoke session");
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const { data } = await axiosInstance.post(
        "/user/security/sessions/revoke-other"
      );
      toast.success(`Signed out ${data.revokedCount || 0} other session(s).`);
      loadOverview();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Failed to revoke other sessions"
      );
    }
  };

  const handleRevokeTrustedDevice = async (deviceRecordId: string) => {
    try {
      await axiosInstance.delete(
        `/user/security/trusted-devices/${deviceRecordId}`
      );
      toast.success("Trusted device revoked.");
      loadOverview();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Failed to revoke trusted device"
      );
    }
  };

  const handleRevokeAllTrustedDevices = async () => {
    try {
      await axiosInstance.delete("/user/security/trusted-devices");
      toast.success("All trusted devices revoked.");
      loadOverview();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Failed to revoke trusted devices"
      );
    }
  };

  if (!user) {
    return (
      <main className="flex-1 p-6 max-w-4xl mx-auto">
        <div className="rounded-xl border border-border bg-card text-card-foreground p-10 text-center space-y-4">
          <ShieldCheck className="w-12 h-12 mx-auto text-emerald-600" />
          <h1 className="text-2xl font-bold">Account Security &amp; Preferences</h1>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Sign in to view your detailed login history, active sessions, trusted browsers &amp; devices, OTP logs, and saved theme preferences.
          </p>
          <Button
            onClick={() => setIsSignInModalOpen(true)}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            Sign in to Continue
          </Button>
        </div>
      </main>
    );
  }

  const stats = overview?.securityStats || {};
  const activeSessions: any[] = overview?.activeSessions || [];
  const trustedDevices: any[] = overview?.trustedDevices || [];
  const loginHistory: any[] = overview?.loginHistory || [];

  const filteredHistory = loginHistory.filter((item) => {
    if (historyFilter === "success") {
      return ["success", "signed_out", "revoked"].includes(item.status);
    }
    if (historyFilter === "failed") {
      return item.status === "otp_failed" || (item.otpFailedAttempts || 0) > 0;
    }
    if (historyFilter === "pending") {
      return item.status === "otp_pending";
    }
    return true;
  });

  const activeTheme = user.themePreference || "dark";
  const themeSource = user.themeSource || "auto";
  const istAdaptiveNow = getAdaptiveThemeForIST();

  return (
    <main className="flex-1 p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            Account Security &amp; Personalization
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review login activity, manage active sessions &amp; trusted devices, and configure your adaptive theme and OTP settings.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadOverview}
          disabled={loading}
          className="gap-2 self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh Activity
        </Button>
      </div>

      {/* Security Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Active Sessions</p>
          <p className="text-2xl font-bold mt-1">{stats.activeSessionsCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Trusted Devices</p>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {stats.activeTrustedDevicesCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Verified Logins</p>
          <p className="text-2xl font-bold mt-1">{stats.successfulLogins ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Failed OTP Attempts</p>
          <p className="text-2xl font-bold mt-1 text-red-600 dark:text-red-400">
            {stats.failedOtpAttempts ?? 0}
          </p>
        </div>
      </div>

      {/* Appearance & Security Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Adaptive Theme & Profile Persistence */}
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                {activeTheme === "light" ? (
                  <Sun className="w-5 h-5 text-amber-500" />
                ) : (
                  <Moon className="w-5 h-5 text-indigo-400" />
                )}
                Theme &amp; IST Time Adaptation
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Logins between 5:00 AM and 12:00 PM IST automatically enable Light theme; other hours default to Dark theme. Manual changes save to your profile across sessions and devices.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-muted/50 border border-border p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="w-3.5 h-3.5" />
              Current IST: <strong className="text-foreground">{istTimeStr || "—"}</strong>{" "}
              (Auto rule: <strong className="capitalize">{istAdaptiveNow}</strong>)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-background border border-border font-medium capitalize">
              Active: {activeTheme} ({themeSource === "manual" ? "Manual Saved" : "Auto IST"})
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant={themeSource === "manual" && activeTheme === "light" ? "default" : "outline"}
              onClick={() => handleThemeSelect("light")}
              className="gap-2"
            >
              <Sun className="w-4 h-4" />
              Light
            </Button>
            <Button
              type="button"
              variant={themeSource === "manual" && activeTheme === "dark" ? "default" : "outline"}
              onClick={() => handleThemeSelect("dark")}
              className="gap-2"
            >
              <Moon className="w-4 h-4" />
              Dark
            </Button>
            <Button
              type="button"
              variant={themeSource === "auto" ? "default" : "outline"}
              onClick={() => handleThemeSelect("auto")}
              className="gap-2"
            >
              <Clock className="w-4 h-4" />
              Auto (IST)
            </Button>
          </div>
        </section>

        {/* OTP Channels & Trusted Device Duration */}
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-red-600 dark:text-red-400" />
              OTP Verification &amp; Trust Policy
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Logins from a new browser, device, IP address, city, or state require OTP verification via your registered email or mobile number.
            </p>
          </div>

          <form onSubmit={handleSaveSecuritySettings} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" /> Registered Email
                </Label>
                <Input value={user.email || ""} disabled className="text-xs opacity-80" />
              </div>

              <div className="space-y-1">
                <Label htmlFor="sec-phone" className="text-xs flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5" /> Registered Mobile (SMS OTP)
                </Label>
                <Input
                  id="sec-phone"
                  type="tel"
                  placeholder="+91 9876543210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1 flex-1">
                <Label htmlFor="trust-days" className="text-xs">
                  Default Trusted Device Period (1–365 days)
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="trust-days"
                    type="number"
                    min={1}
                    max={365}
                    value={trustDays}
                    onChange={(e) => setTrustDays(Number(e.target.value))}
                    className="w-28 text-xs"
                  />
                  <span className="text-xs text-muted-foreground">days</span>
                </div>
              </div>

              <Button type="submit" disabled={savingSettings} className="gap-2">
                <Save className="w-4 h-4" />
                {savingSettings ? "Saving..." : "Save Policy"}
              </Button>
            </div>
          </form>
        </section>
      </div>

      {/* Active Sessions */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Active Sessions</h2>
            <p className="text-xs text-muted-foreground">
              Manage currently signed-in sessions across browsers and devices.
            </p>
          </div>
          {activeSessions.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRevokeOtherSessions}
              className="text-red-600 dark:text-red-400 border-red-300 dark:border-red-900 gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Sign out all other sessions
            </Button>
          )}
        </div>

        {activeSessions.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">No active sessions found.</p>
        ) : (
          <div className="space-y-3">
            {activeSessions.map((sess) => (
              <div
                key={sess._id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border border-border p-4 bg-muted/20"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <DeviceIcon type={sess.deviceType} />
                    <span className="font-semibold text-sm">
                      {sess.browserName} {sess.browserVersion} on {sess.os} {sess.osVersion}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
                      {sess.deviceType}
                      {sess.deviceModel && sess.deviceModel !== "Unavailable"
                        ? ` • ${sess.deviceModel}`
                        : ""}
                    </span>
                    {sess.isCurrentSession && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Current Session
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="font-mono">IP: {sess.ipAddress}</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {sess.approximateLocation ||
                        [sess.city, sess.state, sess.country].filter(Boolean).join(", ")}
                    </span>
                    <span>Signed in: {formatISTDateTime(sess.loginTimestamp)}</span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRevokeSession(sess.sessionId, sess.isCurrentSession)}
                  className="gap-1.5 self-start md:self-center text-red-600 dark:text-red-400"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {sess.isCurrentSession ? "Sign out" : "Revoke Session"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Trusted Devices */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Trusted Browsers &amp; Devices</h2>
            <p className="text-xs text-muted-foreground">
              Trusted browsers/devices skip repeated OTP prompts until expired or revoked, provided IP, browser, device, city, and state match.
            </p>
          </div>
          {trustedDevices.some((d) => d.trustStatus === "active") && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRevokeAllTrustedDevices}
              className="text-red-600 dark:text-red-400 gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Revoke All Trust
            </Button>
          )}
        </div>

        {trustedDevices.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            No trusted devices recorded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {trustedDevices.map((td) => (
              <div
                key={td._id}
                className="rounded-lg border border-border p-4 bg-muted/20 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm">
                      <DeviceIcon type={td.deviceType} />
                      <span>{td.deviceLabel || `${td.browserName} on ${td.os}`}</span>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full capitalize ${
                        td.trustStatus === "active"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : td.trustStatus === "expired"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {td.trustStatus}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>
                      Device: {td.deviceType}
                      {td.deviceModel && td.deviceModel !== "Unavailable"
                        ? ` (${td.deviceModel})`
                        : ""}{" "}
                      • Browser: {td.browserName} {td.browserVersion}
                    </p>
                    <p className="font-mono">IP: {td.ipAddress}</p>
                    <p>
                      Location: {td.city}, {td.state}, {td.country}
                    </p>
                    <p>
                      Trusted: {formatISTDateTime(td.trustedAt)} ({td.trustDurationDays}d)
                    </p>
                    <p>Expires: {formatISTDateTime(td.expiresAt)}</p>
                  </div>
                </div>

                {td.trustStatus === "active" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRevokeTrustedDevice(td._id)}
                    className="w-full gap-1.5 text-red-600 dark:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke Trust
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Detailed Login History & OTP Audit Log */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Login History &amp; OTP Verification Log</h2>
            <p className="text-xs text-muted-foreground">
              Complete audit trail of login attempts, OTP challenges, failed verifications, IP addresses, device specs, and locations.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "All" },
              { id: "success", label: "Successful" },
              { id: "failed", label: "Failed OTP" },
              { id: "pending", label: "Pending" },
            ].map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                variant={historyFilter === tab.id ? "default" : "outline"}
                onClick={() => setHistoryFilter(tab.id as any)}
                className="text-xs"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            No matching login records found.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredHistory.map((item) => {
              const badge = STATUS_BADGES[item.status] || {
                label: item.status,
                className: "bg-muted text-foreground border-border",
              };

              return (
                <div
                  key={item._id}
                  className="rounded-lg border border-border p-4 space-y-2.5 bg-muted/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {item.isCurrentSession && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                          This Session
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground capitalize">
                        Method: {item.authMethod || "google"} • Theme: {item.themeApplied || "dark"}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {formatISTDateTime(item.loginTimestamp)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                    <div className="flex items-start gap-1.5">
                      <Globe className="w-3.5 h-3.5 mt-0.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-muted-foreground">Browser</p>
                        <p className="font-medium">
                          {item.browserName} {item.browserVersion}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5">
                      <Monitor className="w-3.5 h-3.5 mt-0.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-muted-foreground">OS &amp; Device</p>
                        <p className="font-medium">
                          {item.os} {item.osVersion} • {item.deviceType}
                          {item.deviceModel && item.deviceModel !== "Unavailable"
                            ? ` (${item.deviceModel})`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 mt-0.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-muted-foreground">Public IP</p>
                        <p className="font-mono font-medium">{item.ipAddress}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-muted-foreground">Location</p>
                        <p className="font-medium">
                          {item.city}, {item.state}, {item.country}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.approximateLocation}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* OTP & Verification Metadata */}
                  {(item.otpRequired || (item.otpFailedAttempts || 0) > 0) && (
                    <div className="pt-2 border-t border-border/60 flex flex-wrap items-center gap-2 text-xs">
                      {item.otpRequired && (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          {item.otpVerified ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : item.status === "otp_failed" ? (
                            <XCircle className="w-3.5 h-3.5 text-red-600" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          OTP via <strong className="uppercase">{item.otpChannel}</strong>{" "}
                          {item.otpDestination ? `(${item.otpDestination})` : ""}
                        </span>
                      )}

                      {Array.isArray(item.otpTriggerReasons) &&
                        item.otpTriggerReasons.map((r: string) => (
                          <span
                            key={r}
                            className="px-2 py-0.5 rounded bg-muted text-muted-foreground text-[11px]"
                          >
                            {TRIGGER_LABELS[r] || r}
                          </span>
                        ))}

                      {(item.otpFailedAttempts || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 font-semibold text-[11px]">
                          <ShieldAlert className="w-3 h-3" />
                          {item.otpFailedAttempts} failed OTP attempt
                          {item.otpFailedAttempts === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
