import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CreditCard, History, IndianRupee } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { apiRequest } from "@/services/apiClient";
import { gstInvoiceService } from "@/services/gstInvoiceService";
import type { GstInvoice } from "@/types";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getTodayISO,
} from "@/utils/dateFormatter";

export interface CustomerPaymentRow {
  id: string;
  invoiceId: string;
  paymentDate: string;
  amount: number;
  paymentMode: string;
  referenceNo?: string;
  notes?: string;
  createdAt?: string;
}

interface PaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: GstInvoice | null;
  onRecorded: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  open,
  onOpenChange,
  invoice,
  onRecorded,
}) => {
  const { language } = useLanguage();
  const { showToast } = useToast();

  const [payments, setPayments] = useState<CustomerPaymentRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayISO());
  const [paymentMode, setPaymentMode] = useState("Bank Transfer");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !invoice) return;
    setFormError(null);
    setPaymentDate(getTodayISO());
    setReferenceNo("");
    setNotes("");
    setLoadingHistory(true);

    void apiRequest<CustomerPaymentRow[]>(
      `/billing/payments?invoiceId=${encodeURIComponent(invoice.id)}`
    )
      .then((rows) => {
        setPayments(rows);
        const paid = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
        const remaining = Math.max(0, Number(invoice.netAmount) - paid);
        setAmount(remaining > 0 ? String(Number(remaining.toFixed(2))) : "");
      })
      .catch(() => {
        setPayments([]);
        setAmount(String(Number(invoice.netAmount.toFixed(2))));
      })
      .finally(() => setLoadingHistory(false));
  }, [open, invoice]);

  const paidTotal = useMemo(
    () => payments.reduce((sum, p) => sum + Number(p.amount || 0), 0),
    [payments]
  );

  const remainingBalance = invoice
    ? Math.max(0, Number((invoice.netAmount - paidTotal).toFixed(2)))
    : 0;

  if (!invoice) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError(
        language === "ta"
          ? "செல்லுபடியாகும் தொகையை உள்ளிடவும் (> 0)."
          : "Enter a valid payment amount greater than ₹0."
      );
      return;
    }

    if (numAmount > remainingBalance + 0.01 && remainingBalance > 0) {
      setFormError(
        language === "ta"
          ? `தொகை நிலுவைத் தொகையை (${formatCurrencyINR(remainingBalance)}) விட அதிகமாக இருக்கக்கூடாது.`
          : `Amount cannot exceed remaining balance (${formatCurrencyINR(remainingBalance)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await gstInvoiceService.recordPaymentAsync({
        invoiceId: invoice.id,
        paymentDate,
        amount: numAmount,
        paymentMode,
        referenceNo: referenceNo.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      showToast(
        language === "ta"
          ? `பணம் பதிவு செய்யப்பட்டது (${result.status})`
          : `Payment recorded — Invoice status: ${result.status}`,
        "success"
      );
      onRecorded();
      onOpenChange(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to record payment"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            {language === "ta"
              ? `பணம் பதிவு செய் — #${invoice.invoiceNo}`
              : `Record Payment — Invoice #${invoice.invoiceNo}`}
          </DialogTitle>
          <DialogDescription>
            {invoice.partyName} • {formatDateDDMMYYYY(invoice.invoiceDate)}
          </DialogDescription>
        </DialogHeader>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 gap-3 rounded-2xl border border-border/60 bg-muted/40 p-3.5 text-center">
          <div>
            <p className="text-xs text-muted-foreground">
              {language === "ta" ? "மொத்தத் தொகை" : "Net Amount"}
            </p>
            <p className="mt-0.5 text-base font-bold">
              {formatCurrencyINR(invoice.netAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">
              {language === "ta" ? "செலுத்தியது" : "Paid"}
            </p>
            <p className="mt-0.5 text-base font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrencyINR(paidTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">
              {language === "ta" ? "நிலுவை" : "Balance"}
            </p>
            <p className="mt-0.5 text-base font-bold text-amber-600 dark:text-amber-400">
              {formatCurrencyINR(remainingBalance)}
            </p>
          </div>
        </div>

        {/* Payment Form */}
        {invoice.status !== "Paid" && invoice.status !== "Cancelled" ? (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="pay-amount">
                  {language === "ta" ? "தொகை (₹) *" : "Amount (₹) *"}
                </Label>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1"
                  required
                />
              </div>
              <div>
                <Label htmlFor="pay-date">
                  {language === "ta" ? "பணம் பெற்ற தேதி *" : "Payment Date *"}
                </Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="mt-1"
                  required
                />
              </div>
              <div>
                <Label htmlFor="pay-mode">
                  {language === "ta" ? "பணம் செலுத்தும் முறை" : "Payment Method"}
                </Label>
                <Select
                  id="pay-mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="mt-1"
                >
                  <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="pay-ref">
                  {language === "ta" ? "குறிப்பு எண்" : "Reference / UTR No"}
                </Label>
                <Input
                  id="pay-ref"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="UTR / Cheque / Receipt #"
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="pay-notes">
                {language === "ta" ? "குறிப்புகள்" : "Notes (Optional)"}
              </Label>
              <Input
                id="pay-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1"
              />
            </div>

            {formError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-300">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {language === "ta" ? "ரத்து" : "Cancel"}
              </Button>
              <Button type="submit" disabled={submitting}>
                <IndianRupee className="h-4 w-4" />
                {submitting
                  ? language === "ta"
                    ? "சேமிக்கிறது..."
                    : "Recording..."
                  : language === "ta"
                    ? "பணம் பதிவு செய்"
                    : "Record Payment"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {language === "ta"
                ? "இந்த பில் முழுவதும் செலுத்தப்பட்டுவிட்டது."
                : "This invoice is fully settled."}
            </span>
          </div>
        )}

        {/* Payment History */}
        <div className="border-t border-border/60 pt-3">
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold">
            <History className="h-4 w-4 text-primary" />
            {language === "ta" ? "பணம் செலுத்திய விவரம்" : "Payment History"}
          </h4>
          {loadingHistory ? (
            <p className="text-xs text-muted-foreground">Loading...</p>
          ) : payments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {language === "ta"
                ? "இதுவரை பணம் பதிவு செய்யப்படவில்லை."
                : "No payments recorded for this invoice yet."}
            </p>
          ) : (
            <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {formatCurrencyINR(p.amount)} • {p.paymentMode}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDateDDMMYYYY(p.paymentDate)}
                      {p.referenceNo ? ` • Ref: ${p.referenceNo}` : ""}
                    </p>
                  </div>
                  <Badge variant="success">Paid</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
