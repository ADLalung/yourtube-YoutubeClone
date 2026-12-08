"use client";
import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCw,
  Shield,
  Smartphone,
  Building,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import axiosInstance from "@/lib/axiosinstance";

interface RazorpayCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderData: {
    orderId: string;
    amount: number; // in paise
    amountInRupees: number;
    currency: string;
    keyId: string;
    invoiceNumber: string;
    plan: string;
    billingCycle: string;
    transactionId: string;
  } | null;
  user: any;
  onSuccess: (result: any) => void;
}

export default function RazorpayCheckoutModal({
  isOpen,
  onClose,
  orderData,
  user,
  onSuccess,
}: RazorpayCheckoutModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<"card" | "upi" | "netbanking">("card");
  const [isProcessing, setIsProcessing] = useState(false);
  const [networkInterrupted, setNetworkInterrupted] = useState(false);
  const [interruptedPayload, setInterruptedPayload] = useState<any>(null);

  if (!orderData) return null;

  // 1. Process Successful Test Payment
  const handleSimulatedSuccess = async () => {
    try {
      setIsProcessing(true);
      setNetworkInterrupted(false);

      // Generate a mock payment ID and valid test signature
      const mockPaymentId = `pay_test_${Math.random().toString(36).substring(2, 10)}${Date.now().toString().slice(-4)}`;
      const mockSignature = `sig_test_${Math.random().toString(36).substring(2, 16)}`;

      const verifyPayload = {
        userId: user?._id,
        orderId: orderData.orderId,
        paymentId: mockPaymentId,
        signature: mockSignature,
        isSimulated: true,
      };

      const { data } = await axiosInstance.post("/subscription/verify-payment", verifyPayload);

      if (data.success) {
        toast.success(`Payment verified! Upgraded to ${orderData.plan} plan.`);
        onSuccess(data);
      } else {
        toast.error(data.message || "Payment verification failed.");
      }
    } catch (err: any) {
      console.error("Verification error:", err);
      toast.error(err.response?.data?.message || err.message || "Payment verification error");
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. Process Failed Transaction (Declined by bank / Invalid CVV)
  const handleSimulatedFailure = async () => {
    try {
      setIsProcessing(true);
      const failedPaymentId = `pay_declined_${Date.now()}`;
      await axiosInstance.post("/subscription/payment-failed", {
        userId: user?._id,
        orderId: orderData.orderId,
        paymentId: failedPaymentId,
        failureReason: "Transaction declined: Insufficient funds or invalid card credentials in test mode",
      });

      toast.error("Payment Failed: Card declined by issuing bank (Simulated Failure).");
      onClose();
    } catch (err: any) {
      console.error("Failure log error:", err);
      toast.error("Transaction failed.");
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  // 3. Process Cancelled Payment (User closes checkout)
  const handleSimulatedCancel = async () => {
    try {
      setIsProcessing(true);
      await axiosInstance.post("/subscription/payment-cancelled", {
        userId: user?._id,
        orderId: orderData.orderId,
        reason: "User closed checkout dialog without paying",
      });

      toast.info("Payment cancelled. You have not been charged.");
      onClose();
    } catch (err: any) {
      toast.info("Payment cancelled.");
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  // 4. Simulate Network Interruption & Recovery
  const handleSimulateNetworkInterruption = () => {
    setIsProcessing(true);
    // Simulates an abrupt disconnect during verification
    const pendingPaymentId = `pay_net_${Date.now()}`;
    const pendingSignature = `sig_net_${Date.now()}`;
    setInterruptedPayload({
      userId: user?._id,
      orderId: orderData.orderId,
      paymentId: pendingPaymentId,
      signature: pendingSignature,
      isSimulated: true,
    });

    setTimeout(() => {
      setIsProcessing(false);
      setNetworkInterrupted(true);
      toast.warning("Network connection lost during gateway handshake! (Simulated Interruption)");
    }, 1000);
  };

  // Retry after Network Interruption
  const handleRetryInterruptedPayment = async () => {
    if (!interruptedPayload) return;
    try {
      setIsProcessing(true);
      const { data } = await axiosInstance.post("/subscription/verify-payment", interruptedPayload);

      if (data.success) {
        toast.success("Network reconnected! Payment successfully verified.");
        setNetworkInterrupted(false);
        onSuccess(data);
      } else {
        toast.error("Verification retry failed.");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to verify after retry.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg p-0 bg-white overflow-hidden shadow-2xl border">
        {/* Razorpay Brand Header */}
        <div className="bg-[#0c2340] text-white p-5 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold tracking-wider text-blue-400 text-lg">Razorpay</span>
              <span className="bg-amber-400 text-black text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                Test Mode
              </span>
            </div>
            <p className="text-xs text-gray-300 mt-1">
              YourTube {orderData.plan} Plan • {orderData.billingCycle}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-300">Amount Due</p>
            <p className="text-2xl font-black text-white">₹{orderData.amountInRupees.toLocaleString("en-IN")}</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Network Interruption Alert Screen */}
          {networkInterrupted ? (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-lg space-y-3">
              <div className="flex items-center gap-2 text-amber-800 font-semibold">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                Network Interruption Detected
              </div>
              <p className="text-xs text-amber-700">
                The connection dropped while communicating with the payment processor. The transaction was preserved in
                our database (Order: <span className="font-mono">{orderData.orderId}</span>). Click retry to verify the transaction.
              </p>
              <div className="flex gap-2 pt-2">
                <Button
                  onClick={handleRetryInterruptedPayment}
                  disabled={isProcessing}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isProcessing ? "animate-spin" : ""}`} />
                  Retry Verification Now
                </Button>
                <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
                  Close & Check Status
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Method Selector Tabs */}
              <div className="flex rounded-lg border bg-gray-50 p-1">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("card")}
                  className={`flex-1 py-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === "card" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Cards (Test)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("upi")}
                  className={`flex-1 py-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === "upi" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  UPI / QR
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("netbanking")}
                  className={`flex-1 py-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === "netbanking"
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  <Building className="w-3.5 h-3.5" />
                  Net Banking
                </button>
              </div>

              {/* Method Detail Box */}
              {paymentMethod === "card" && (
                <div className="space-y-3 p-3 bg-gray-50/70 border rounded-lg text-xs">
                  <div>
                    <label className="text-gray-600 font-medium">Test Card Number</label>
                    <Input
                      readOnly
                      value="4111 •••• •••• 1111 (Visa Standard Test)"
                      className="bg-white font-mono text-xs mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-gray-600 font-medium">Valid Thru</label>
                      <Input readOnly value="12 / 28" className="bg-white font-mono text-xs mt-1" />
                    </div>
                    <div>
                      <label className="text-gray-600 font-medium">CVV</label>
                      <Input readOnly value="123" className="bg-white font-mono text-xs mt-1" />
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === "upi" && (
                <div className="p-3 bg-gray-50 border rounded-lg text-xs space-y-2">
                  <label className="text-gray-600 font-medium">Test Virtual Payment Address (VPA)</label>
                  <Input readOnly value="success@razorpay" className="bg-white font-mono text-xs" />
                  <p className="text-[11px] text-gray-500">Auto-approves instantaneously in Razorpay test mode.</p>
                </div>
              )}

              {paymentMethod === "netbanking" && (
                <div className="p-3 bg-gray-50 border rounded-lg text-xs space-y-2">
                  <label className="text-gray-600 font-medium">Selected Test Bank</label>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {["HDFC Bank", "SBI Bank", "ICICI Bank"].map((bank, i) => (
                      <div
                        key={bank}
                        className={`p-2 border rounded text-center cursor-pointer font-medium ${
                          i === 0 ? "border-blue-600 bg-blue-50 text-blue-800" : "bg-white text-gray-600"
                        }`}
                      >
                        {bank}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Order Metadata */}
              <div className="text-[11px] text-gray-500 space-y-1 border-t pt-3">
                <div className="flex justify-between">
                  <span>Order ID:</span>
                  <span className="font-mono text-gray-700">{orderData.orderId}</span>
                </div>
                <div className="flex justify-between">
                  <span>Invoice Reference:</span>
                  <span className="font-mono text-gray-700">{orderData.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Billing User:</span>
                  <span className="text-gray-700">{user?.email}</span>
                </div>
              </div>

              {/* Test Action Buttons */}
              <div className="space-y-2 pt-2">
                <Button
                  onClick={handleSimulatedSuccess}
                  disabled={isProcessing}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-2.5 gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isProcessing ? "Processing & Verifying..." : `Pay ₹${orderData.amountInRupees} (Simulate Success)`}
                </Button>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSimulatedFailure}
                    disabled={isProcessing}
                    className="text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1" />
                    Fail Payment
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSimulatedCancel}
                    disabled={isProcessing}
                    className="text-xs text-gray-600 hover:bg-gray-100"
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSimulateNetworkInterruption}
                    disabled={isProcessing}
                    className="text-xs text-amber-600 border-amber-200 hover:bg-amber-50"
                  >
                    <RotateCw className="w-3.5 h-3.5 mr-1" />
                    Drop Network
                  </Button>
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 border-t pt-3">
            <Lock className="w-3 h-3 text-emerald-600" />
            256-bit SSL encrypted • Razorpay Test Sandbox Verified
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
