"use client";
import React, { useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Printer, Download, CheckCircle, Mail, ShieldCheck, X } from "lucide-react";
import { format } from "date-fns";

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: any;
}

export default function InvoiceModal({ isOpen, onClose, invoice }: InvoiceModalProps) {
  const printRef = useRef<HTMLDivElement>(null);

  if (!invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const formattedDate = invoice.createdAt
    ? format(new Date(invoice.createdAt), "MMMM d, yyyy · h:mm a")
    : format(new Date(), "MMMM d, yyyy");

  const formattedStart = invoice.subscriptionStartDate
    ? format(new Date(invoice.subscriptionStartDate), "MMM d, yyyy")
    : "—";

  const formattedExpiry = invoice.expiryDate
    ? format(new Date(invoice.expiryDate), "MMM d, yyyy")
    : "—";

  const subtotal = invoice.invoiceDetails?.subtotal || (Number(invoice.amount) / 1.18).toFixed(2);
  const tax = invoice.invoiceDetails?.taxAmount || (Number(invoice.amount) - Number(subtotal)).toFixed(2);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 bg-white">
        <DialogHeader className="p-6 pb-2 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-red-600 text-white rounded font-bold text-sm">YT</span>
              <DialogTitle className="text-xl font-bold">Tax Invoice & Payment Receipt</DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={handlePrint} className="gap-1.5">
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Printable Invoice Container */}
        <div ref={printRef} className="p-6 space-y-6 text-gray-800 printable-area">
          {/* Header row */}
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-2xl font-black text-red-600">YourTube Inc.</h2>
              <p className="text-xs text-gray-500 mt-1">Digital Streaming & Content Services</p>
              <p className="text-xs text-gray-500">GSTIN: 29AABCU9603R1ZM</p>
              <p className="text-xs text-gray-500">123 Streamway Blvd, Bangalore, KA - 560001, India</p>
            </div>
            <div className="text-right">
              <span className="inline-block px-2.5 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800 uppercase tracking-wide">
                Paid Successfully ✓
              </span>
              <p className="text-xs text-gray-500 mt-2">Invoice #</p>
              <p className="font-mono font-bold text-sm text-gray-900">{invoice.invoiceNumber || "INV-001"}</p>
              <p className="text-xs text-gray-500 mt-1">Date: {formattedDate}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-lg border text-sm">
            <div>
              <p className="text-xs uppercase font-semibold text-gray-500">Billed To</p>
              <p className="font-bold text-gray-900 mt-1">{invoice.userName || "Subscriber"}</p>
              <p className="text-gray-600">{invoice.userEmail}</p>
              <p className="text-xs text-gray-500 mt-1">Payment Method: {invoice.paymentMethod || "Razorpay Test Mode"}</p>
            </div>
            <div>
              <p className="text-xs uppercase font-semibold text-gray-500">Transaction Identifiers</p>
              <p className="text-xs text-gray-600 mt-1">
                Payment ID: <span className="font-mono font-semibold text-gray-900">{invoice.paymentId || "—"}</span>
              </p>
              <p className="text-xs text-gray-600">
                Order ID: <span className="font-mono text-gray-800">{invoice.orderId || "—"}</span>
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Validity: <span className="font-semibold text-emerald-700">{formattedStart} to {formattedExpiry}</span>
              </p>
            </div>
          </div>

          {/* Line item table */}
          <div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-gray-200 bg-gray-50">
                  <th className="text-left py-2 px-3 font-semibold text-gray-600">Description</th>
                  <th className="text-center py-2 px-3 font-semibold text-gray-600">Cycle</th>
                  <th className="text-right py-2 px-3 font-semibold text-gray-600">Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-100">
                  <td className="py-3 px-3">
                    <p className="font-bold text-gray-900">YourTube {invoice.plan} Subscription</p>
                    <p className="text-xs text-gray-500">High-speed streaming, offline downloads & ad-free access</p>
                  </td>
                  <td className="py-3 px-3 text-center capitalize text-gray-700">
                    {invoice.billingCycle || "Monthly"}
                  </td>
                  <td className="py-3 px-3 text-right font-medium text-gray-800">
                    ₹{Number(subtotal).toFixed(2)}
                  </td>
                </tr>
                <tr className="text-xs text-gray-600 border-b border-gray-100">
                  <td colSpan={2} className="py-2 px-3 text-right">Applicable IGST / GST (18%)</td>
                  <td className="py-2 px-3 text-right">₹{Number(tax).toFixed(2)}</td>
                </tr>
                <tr className="font-bold text-base bg-gray-50">
                  <td colSpan={2} className="py-3 px-3 text-right text-gray-900">Total Paid (Inclusive of all taxes):</td>
                  <td className="py-3 px-3 text-right text-red-600">₹{Number(invoice.amount).toLocaleString("en-IN")}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Features Included */}
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded text-xs space-y-1">
            <p className="font-semibold text-amber-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
              Verified Plan Features Unlocked
            </p>
            <p className="text-amber-800">
              Unlimited video playback, ad-free viewing, offline downloads, multi-device support, and high-speed streaming are active on your account.
            </p>
          </div>

          {/* Support Information */}
          <div className="border-t pt-4 text-xs text-gray-500 flex flex-col sm:flex-row justify-between gap-2">
            <div>
              <p className="font-semibold text-gray-700">Customer Support:</p>
              <p>Email: support@yourtube.com | Helpline: +91 1800-YOUR-TUBE</p>
            </div>
            <div className="sm:text-right">
              <p>Thank you for choosing YourTube Premium!</p>
              <p className="text-[11px] text-gray-400">Computer generated invoice. No signature required.</p>
            </div>
          </div>
        </div>

        <div className="p-4 bg-gray-50 border-t flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
