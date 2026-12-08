"use client";
import React, { useState, useEffect } from "react";
import Head from "next/head";
import Link from "next/link";
import { format, formatDistanceToNow } from "date-fns";
import {
  Crown,
  Check,
  X,
  Shield,
  Zap,
  Download,
  Tv,
  Smartphone,
  Calendar,
  CreditCard,
  RotateCcw,
  AlertCircle,
  FileText,
  Sparkles,
  ChevronRight,
  Clock,
  HelpCircle,
  TrendingUp,
  Award,
  Layers,
  ArrowUpRight,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";
import RazorpayCheckoutModal from "@/components/RazorpayCheckoutModal";
import InvoiceModal from "@/components/InvoiceModal";

const TIER_COLORS: Record<string, { bg: string; text: string; border: string; gradient: string }> = {
  Free: {
    bg: "bg-gray-100",
    text: "text-gray-700",
    border: "border-gray-300",
    gradient: "from-gray-500 to-gray-700",
  },
  Bronze: {
    bg: "bg-amber-100",
    text: "text-amber-900",
    border: "border-amber-400",
    gradient: "from-amber-600 to-amber-800",
  },
  Silver: {
    bg: "bg-slate-200",
    text: "text-slate-800",
    border: "border-slate-400",
    gradient: "from-slate-500 to-slate-700",
  },
  Gold: {
    bg: "bg-yellow-100",
    text: "text-yellow-900",
    border: "border-yellow-400",
    gradient: "from-yellow-500 to-amber-600",
  },
};

export default function SubscriptionPage() {
  const { user, refreshUser } = useUser();

  const [activeTab, setActiveTab] = useState<"plans" | "dashboard" | "history">("plans");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly" | "yearly">("monthly");
  const [plans, setPlans] = useState<any[]>([]);
  const [status, setStatus] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [isDowngradeDialogOpen, setIsDowngradeDialogOpen] = useState(false);
  const [downgradeTarget, setDowngradeTarget] = useState<string>("Free");
  const [actionLoading, setActionLoading] = useState(false);

  // Load plans & user subscription status
  const fetchData = async () => {
    try {
      setLoading(true);
      const plansRes = await axiosInstance.get("/subscription/plans");
      if (plansRes.data?.plans) {
        setPlans(plansRes.data.plans);
      }

      if (user?._id) {
        const [statusRes, historyRes] = await Promise.all([
          axiosInstance.get(`/subscription/status/${user._id}`),
          axiosInstance.get(`/subscription/billing-history/${user._id}`),
        ]);
        setStatus(statusRes.data?.subscription || null);
        setHistory(historyRes.data?.history || []);
      }
    } catch (err: any) {
      console.error("Error loading subscription data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user?._id]);

  // Initiation of Upgrade / Purchase
  const handleInitiatePlan = async (planTier: string) => {
    if (!user) {
      toast.error("Please sign in to subscribe or manage your plan.");
      return;
    }

    if (planTier === "Free") {
      setDowngradeTarget("Free");
      setIsDowngradeDialogOpen(true);
      return;
    }

    try {
      setActionLoading(true);
      const { data } = await axiosInstance.post("/subscription/create-order", {
        userId: user._id,
        plan: planTier,
        billingCycle,
      });

      if (data.success) {
        setSelectedOrder(data);
        setIsCheckoutOpen(true);
      } else {
        toast.error(data.message || "Could not initialize checkout order.");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || "Checkout initialization error");
    } finally {
      setActionLoading(false);
    }
  };

  // Payment Verification Successful Handler
  const handlePaymentSuccess = async (result: any) => {
    setIsCheckoutOpen(false);
    await refreshUser();
    await fetchData();

    if (result.transaction) {
      setSelectedInvoice(result.transaction);
      setIsInvoiceOpen(true);
    }
  };

  // Toggle Auto-Renewal
  const handleToggleAutoRenew = async () => {
    if (!user?._id) return;
    try {
      setActionLoading(true);
      const { data } = await axiosInstance.post("/subscription/toggle-auto-renew", {
        userId: user._id,
      });
      if (data.success) {
        toast.success(data.message);
        setStatus((prev: any) => ({ ...prev, autoRenew: data.autoRenew }));
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update renewal setting");
    } finally {
      setActionLoading(false);
    }
  };

  // Cancel Subscription
  const handleCancelSubscription = async () => {
    if (!user?._id) return;
    try {
      setActionLoading(true);
      const { data } = await axiosInstance.post("/subscription/cancel", {
        userId: user._id,
        reason: "User requested cancellation from dashboard",
      });
      if (data.success) {
        toast.success(data.message);
        setIsCancelDialogOpen(false);
        await refreshUser();
        await fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to cancel subscription");
    } finally {
      setActionLoading(false);
    }
  };

  // Downgrade Subscription
  const handleConfirmDowngrade = async (immediate: boolean = false) => {
    if (!user?._id) return;
    try {
      setActionLoading(true);
      const { data } = await axiosInstance.post("/subscription/downgrade", {
        userId: user._id,
        targetTier: downgradeTarget,
        immediate,
      });
      if (data.success) {
        toast.success(data.message);
        setIsDowngradeDialogOpen(false);
        await refreshUser();
        await fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to downgrade plan");
    } finally {
      setActionLoading(false);
    }
  };

  const userTier = status?.tier || user?.subscriptionTier || "Free";
  const tierColor = TIER_COLORS[userTier] || TIER_COLORS.Free;

  // Comparison matrix categories
  const matrixFeatures = [
    {
      title: "Streaming Resolution",
      free: "480p SD",
      bronze: "720p HD",
      silver: "1080p FHD",
      gold: "4K Ultra HD + HDR",
    },
    {
      title: "Offline Downloads (Daily)",
      free: "1 video / day",
      bronze: "10 videos / day",
      silver: "30 videos / day",
      gold: "Unlimited (999 / day)",
    },
    {
      title: "Offline Downloads (Monthly)",
      free: "30 videos",
      bronze: "300 videos",
      silver: "900 videos",
      gold: "30,000 videos",
    },
    {
      title: "Simultaneously Registered Devices",
      free: "1 device",
      bronze: "2 devices",
      silver: "5 devices",
      gold: "10 devices",
    },
    {
      title: "Ad-Free Playback",
      free: "No (Ad-Supported)",
      bronze: "100% Ad-Free",
      silver: "100% Ad-Free",
      gold: "100% Ad-Free VIP",
    },
    {
      title: "Exclusive Courses & Masterclasses",
      free: "30-sec preview only",
      bronze: "Limited access",
      silver: "Full Course Access",
      gold: "VIP Masterclasses & Certs",
    },
    {
      title: "Streaming Speed & Buffer Optimization",
      free: "Standard",
      bronze: "Fast Buffer",
      silver: "Ultra-Fast Cache",
      gold: "Dedicated CDN Pipeline",
    },
    {
      title: "Priority Content Access",
      free: "Standard",
      bronze: "Early Premiere Access",
      silver: "Exclusive Premieres",
      gold: "VIP Early Access + Creator Q&A",
    },
    {
      title: "Customer Support",
      free: "Community Forums",
      bronze: "Standard Email Support",
      silver: "Priority Email (within 12h)",
      gold: "24/7 Dedicated VIP Helpline",
    },
  ];

  return (
    <div className="flex-1 min-h-screen bg-gray-50/50 pb-16">
      <Head>
        <title>YourTube Subscription Plans & Dashboard</title>
        <meta name="description" content="Manage your YourTube subscription, upgrade tiers, and view invoices." />
      </Head>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* Top Hero Banner */}
        <div className="rounded-2xl p-6 sm:p-8 bg-gradient-to-r from-red-600 via-rose-600 to-red-800 text-white shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 flex items-center justify-center pointer-events-none">
            <Crown className="w-80 h-80" />
          </div>

          <div className="relative z-10 space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold tracking-wide uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              YourTube Premium Experience
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Unlock Unlimited Entertainment & 4K Streaming
            </h1>
            <p className="text-red-100 text-sm sm:text-base leading-relaxed">
              Experience zero ads, crystal-clear 4K quality, offline downloads, exclusive masterclasses, and priority playback.
            </p>
          </div>
        </div>

        {/* Current Subscription Status Card (If user logged in) */}
        {user && status && (
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
              <div className="flex items-center gap-3">
                <div className={`p-3 rounded-xl ${tierColor.bg} ${tierColor.text}`}>
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-900">Current Plan: {userTier} Tier</h2>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase ${
                        status.status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : status.status === "cancelled"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {status.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {userTier === "Free"
                      ? "Basic plan with limited downloads and standard quality."
                      : `Billed ${status.cycle || "monthly"} • Auto-renew ${status.autoRenew ? "Enabled" : "Disabled"}`}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {userTier !== "Free" && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleInitiatePlan(userTier)}
                      disabled={actionLoading}
                      className="text-xs gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Renew Subscription
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsCancelDialogOpen(true)}
                      disabled={actionLoading}
                      className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      Cancel Plan
                    </Button>
                  </>
                )}
                {userTier === "Free" && (
                  <Button
                    size="sm"
                    onClick={() => setActiveTab("plans")}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs gap-1"
                  >
                    Upgrade Now <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>

            {/* Quota & Validity Metric Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              {/* Validity */}
              <div className="p-4 bg-gray-50 rounded-lg border space-y-1">
                <span className="text-xs text-gray-500 font-medium uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Validity Expiry
                </span>
                <p className="font-bold text-gray-900 text-base">
                  {status.expiresAt ? format(new Date(status.expiresAt), "MMM d, yyyy") : "Never (Free Tier)"}
                </p>
                {status.expiresAt && (
                  <p className="text-xs text-emerald-700 font-medium">
                    {status.remainingDays > 0
                      ? `${status.remainingDays} days ${status.remainingHours} hrs remaining`
                      : "Expiring today"}
                  </p>
                )}
              </div>

              {/* Downloads Quota */}
              <div className="p-4 bg-gray-50 rounded-lg border space-y-1">
                <span className="text-xs text-gray-500 font-medium uppercase tracking-wider flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" />
                  Downloads Remaining Today
                </span>
                <p className="font-bold text-gray-900 text-base">
                  {status.remainingDownloadsToday} / {status.dailyDownloadLimit}
                </p>
                <Progress
                  value={
                    status.dailyDownloadLimit > 0
                      ? (status.usedDownloadsToday / status.dailyDownloadLimit) * 100
                      : 0
                  }
                  className="h-1.5 mt-2"
                />
              </div>

              {/* Streaming Quality */}
              <div className="p-4 bg-gray-50 rounded-lg border space-y-1">
                <span className="text-xs text-gray-500 font-medium uppercase tracking-wider flex items-center gap-1.5">
                  <Tv className="w-3.5 h-3.5" />
                  Max Streaming Quality
                </span>
                <p className="font-bold text-gray-900 text-base">{status.maxQualityLabel}</p>
                <p className="text-xs text-gray-500">
                  {status.adFree ? "100% Ad-Free active" : "Standard ads enabled"}
                </p>
              </div>

              {/* Registered Devices */}
              <div className="p-4 bg-gray-50 rounded-lg border space-y-1">
                <span className="text-xs text-gray-500 font-medium uppercase tracking-wider flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  Registered Devices
                </span>
                <p className="font-bold text-gray-900 text-base">
                  {status.registeredDevicesCount} / {status.maxDevicesAllowed} devices
                </p>
                <p className="text-xs text-gray-500">
                  {userTier === "Gold" ? "Full family support" : "Upgrade for more devices"}
                </p>
              </div>
            </div>

            {/* Auto-renew switch row */}
            {userTier !== "Free" && (
              <div className="flex items-center justify-between p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-amber-700" />
                  <span className="text-amber-900">
                    Auto-Renewal is currently <strong>{status.autoRenew ? "Enabled" : "Disabled"}</strong>.
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleToggleAutoRenew}
                  disabled={actionLoading}
                  className="text-xs h-7 bg-white"
                >
                  {status.autoRenew ? "Turn Off Auto-Renew" : "Turn On Auto-Renew"}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Tab Switcher */}
        <div className="flex border-b border-gray-200">
          <button
            type="button"
            onClick={() => setActiveTab("plans")}
            className={`py-3 px-6 font-semibold text-sm border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "plans"
                ? "border-red-600 text-red-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Crown className="w-4 h-4" />
            Subscription Plans & Pricing
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className={`py-3 px-6 font-semibold text-sm border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "dashboard"
                ? "border-red-600 text-red-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Layers className="w-4 h-4" />
            Feature Comparison Matrix
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`py-3 px-6 font-semibold text-sm border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "history"
                  ? "border-red-600 text-red-600"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <FileText className="w-4 h-4" />
              Billing History & Invoices ({history.length})
            </button>
          )}
        </div>

        {/* TAB 1: Subscription Plans & Cards */}
        {activeTab === "plans" && (
          <div className="space-y-8">
            {/* Billing Cycle Switcher */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <div className="inline-flex items-center p-1 bg-gray-200 rounded-xl shadow-inner">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                    billingCycle === "monthly" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-black"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("quarterly")}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                    billingCycle === "quarterly" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-black"
                  }`}
                >
                  Quarterly
                  <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 text-[10px] rounded-full">
                    Save 16%
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("yearly")}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                    billingCycle === "yearly" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-black"
                  }`}
                >
                  Yearly
                  <span className="px-1.5 py-0.2 bg-red-100 text-red-800 text-[10px] rounded-full">
                    Save 25%
                  </span>
                </button>
              </div>
            </div>

            {/* Plan Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {plans.map((plan) => {
                const isCurrent = userTier === plan.tierName;
                const isGold = plan.tierName === "Gold";
                const isSilver = plan.tierName === "Silver";

                const price = plan.pricing?.[billingCycle] || 0;
                const cycleSuffix =
                  billingCycle === "monthly" ? "/month" : billingCycle === "quarterly" ? "/quarter" : "/year";

                return (
                  <div
                    key={plan.tierName}
                    className={`rounded-2xl bg-white border transition-all duration-300 flex flex-col justify-between overflow-hidden relative ${
                      isGold
                        ? "border-yellow-400 shadow-xl ring-2 ring-yellow-400/20"
                        : isSilver
                        ? "border-slate-400 shadow-md"
                        : isCurrent
                        ? "border-red-500 shadow-md ring-1 ring-red-500/20"
                        : "border-gray-200 shadow-sm hover:shadow-md"
                    }`}
                  >
                    {/* Top Ribbon */}
                    {isGold && (
                      <div className="bg-gradient-to-r from-yellow-500 to-amber-600 text-white text-[11px] font-bold text-center py-1 uppercase tracking-wider">
                        ★ Most Popular VIP Plan
                      </div>
                    )}
                    {isCurrent && !isGold && (
                      <div className="bg-gray-800 text-white text-[11px] font-bold text-center py-1 uppercase tracking-wider">
                        ✓ Your Current Plan
                      </div>
                    )}

                    <div className="p-6 space-y-4">
                      {/* Title & Tagline */}
                      <div>
                        <div className="flex items-center justify-between">
                          <h3 className="text-xl font-bold text-gray-900">{plan.tierName}</h3>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              TIER_COLORS[plan.tierName]?.bg || "bg-gray-100"
                            } ${TIER_COLORS[plan.tierName]?.text || "text-gray-700"}`}
                          >
                            {plan.maxQualityLabel}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1.5 min-h-[32px]">{plan.tagline}</p>
                      </div>

                      {/* Pricing Display */}
                      <div className="pt-2 border-t">
                        <div className="flex items-baseline">
                          <span className="text-3xl font-black text-gray-900">
                            {price === 0 ? "Free" : `₹${price.toLocaleString("en-IN")}`}
                          </span>
                          {price > 0 && <span className="text-xs text-gray-500 ml-1">{cycleSuffix}</span>}
                        </div>
                        {billingCycle !== "monthly" && price > 0 && (
                          <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                            Approx. ₹{Math.round(price / (billingCycle === "quarterly" ? 3 : 12))}/month
                          </p>
                        )}
                      </div>

                      {/* Key Metric Pills */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] py-2 bg-gray-50 rounded-lg p-2.5">
                        <div>
                          <p className="text-gray-500">Downloads</p>
                          <p className="font-bold text-gray-800">{plan.dailyLimit}/day</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Devices</p>
                          <p className="font-bold text-gray-800">{plan.maxDevices} max</p>
                        </div>
                      </div>

                      {/* Feature Checklist */}
                      <div className="space-y-2 text-xs pt-2">
                        {(plan.features || []).map((feature: any, idx: number) => (
                          <div key={idx} className="flex items-start gap-2">
                            {feature.included ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <X className="w-3.5 h-3.5 text-gray-300 shrink-0 mt-0.5" />
                            )}
                            <span className={feature.included ? "text-gray-700 font-medium" : "text-gray-400"}>
                              {feature.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Bottom CTA Button */}
                    <div className="p-6 pt-0">
                      {isCurrent ? (
                        <Button
                          variant="outline"
                          disabled
                          className="w-full text-xs font-semibold bg-gray-50 text-gray-500"
                        >
                          Current Plan
                        </Button>
                      ) : (
                        <Button
                          onClick={() => handleInitiatePlan(plan.tierName)}
                          disabled={actionLoading}
                          className={`w-full text-xs font-bold transition-all ${
                            isGold
                              ? "bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-600 hover:to-amber-700 text-white shadow-md"
                              : "bg-red-600 hover:bg-red-700 text-white"
                          }`}
                        >
                          {plan.tierName === "Free" ? "Downgrade to Free" : `Upgrade to ${plan.tierName}`}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: Feature Comparison Matrix Table */}
        {activeTab === "dashboard" && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="p-6 border-b bg-gray-50/50">
              <h3 className="text-lg font-bold text-gray-900">Plan Feature Comparison Matrix</h3>
              <p className="text-xs text-gray-500 mt-1">
                Progressively enhanced features across Free, Bronze, Silver, and Gold membership tiers.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-100 text-left">
                    <th className="py-3 px-4 font-semibold text-gray-700 w-1/3">Feature / Capability</th>
                    <th className="py-3 px-4 font-bold text-gray-700 text-center">Free Plan</th>
                    <th className="py-3 px-4 font-bold text-amber-800 text-center">Bronze</th>
                    <th className="py-3 px-4 font-bold text-slate-800 text-center">Silver</th>
                    <th className="py-3 px-4 font-bold text-yellow-900 text-center bg-yellow-50/50">Gold (VIP)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {matrixFeatures.map((row, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/60">
                      <td className="py-3.5 px-4 font-medium text-gray-900">{row.title}</td>
                      <td className="py-3.5 px-4 text-center text-gray-600 text-xs">{row.free}</td>
                      <td className="py-3.5 px-4 text-center font-medium text-amber-900 text-xs">{row.bronze}</td>
                      <td className="py-3.5 px-4 text-center font-medium text-slate-800 text-xs">{row.silver}</td>
                      <td className="py-3.5 px-4 text-center font-bold text-yellow-900 text-xs bg-yellow-50/30">
                        {row.gold}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-gray-50 border-t flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-gray-500">
              <p>All plans include high-speed buffering, user playlists, and full watch history preservation.</p>
              <Button size="sm" onClick={() => setActiveTab("plans")} className="bg-red-600 text-white text-xs">
                Choose a Plan
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: Billing History & Invoices */}
        {activeTab === "history" && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm space-y-4">
            <div className="p-6 border-b bg-gray-50/50 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Billing History & Invoices</h3>
                <p className="text-xs text-gray-500 mt-1">
                  View and print official tax invoices and Razorpay payment receipts for all your transactions.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={fetchData} className="text-xs gap-1">
                <RotateCcw className="w-3.5 h-3.5" />
                Refresh
              </Button>
            </div>

            {history.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <CreditCard className="w-12 h-12 mx-auto text-gray-400" />
                <h4 className="font-semibold text-gray-700">No transactions recorded yet</h4>
                <p className="text-xs text-gray-500">Your future subscription invoices will appear here.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-100 text-left text-xs uppercase tracking-wider text-gray-600">
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Plan & Cycle</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Payment ID</th>
                      <th className="py-3 px-4 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {history.map((tx) => (
                      <tr key={tx._id} className="hover:bg-gray-50">
                        <td className="py-3 px-4 font-mono font-bold text-gray-900">
                          {tx.invoiceNumber || "—"}
                        </td>
                        <td className="py-3 px-4 font-medium text-gray-800">
                          {tx.plan} ({tx.billingCycle})
                        </td>
                        <td className="py-3 px-4 text-gray-500">
                          {tx.createdAt ? format(new Date(tx.createdAt), "MMM d, yyyy") : "—"}
                        </td>
                        <td className="py-3 px-4 font-bold text-gray-900">
                          ₹{Number(tx.amount).toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                              tx.paymentStatus === "completed"
                                ? "bg-green-100 text-green-800"
                                : tx.paymentStatus === "failed"
                                ? "bg-red-100 text-red-800"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {tx.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-gray-500">
                          {tx.paymentId || "—"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedInvoice(tx);
                              setIsInvoiceOpen(true);
                            }}
                            className="text-xs text-blue-600 hover:text-blue-800 gap-1 h-7 px-2"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            View Invoice
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Razorpay Test Mode Checkout Modal */}
      {selectedOrder && (
        <RazorpayCheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          orderData={selectedOrder}
          user={user}
          onSuccess={handlePaymentSuccess}
        />
      )}

      {/* Invoice & Receipt Modal */}
      {selectedInvoice && (
        <InvoiceModal
          isOpen={isInvoiceOpen}
          onClose={() => setIsInvoiceOpen(false)}
          invoice={selectedInvoice}
        />
      )}

      {/* Cancel Confirmation Dialog */}
      <Dialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              Cancel Subscription?
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-600 pt-2 leading-relaxed">
              Are you sure you want to cancel your {userTier} subscription? Your benefits will remain active until{" "}
              <strong>
                {status?.expiresAt ? format(new Date(status.expiresAt), "MMMM d, yyyy") : "the end of your period"}
              </strong>
              . Afterwards, your account will smoothly transition to the Free plan with zero loss of watch history,
              likes, or uploads.
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" size="sm" onClick={() => setIsCancelDialogOpen(false)}>
              Keep My Subscription
            </Button>
            <Button
              size="sm"
              onClick={handleCancelSubscription}
              disabled={actionLoading}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Confirm Cancellation
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Downgrade Confirmation Dialog */}
      <Dialog open={isDowngradeDialogOpen} onOpenChange={setIsDowngradeDialogOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-gray-900">Downgrade to {downgradeTarget} Plan</DialogTitle>
            <DialogDescription className="text-xs text-gray-600 pt-2 leading-relaxed">
              Downgrading will reset your daily offline downloads to 1/day and cap streaming resolution to 480p SD. All
              your uploaded videos, channel comments, liked videos, and watch history will be safely preserved.
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" size="sm" onClick={() => setIsDowngradeDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => handleConfirmDowngrade(true)}
              disabled={actionLoading}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              Confirm Downgrade
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
