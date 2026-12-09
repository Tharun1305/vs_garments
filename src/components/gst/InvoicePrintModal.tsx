import React from "react";
import { Printer } from "lucide-react";
import { InvoicePrintSheet } from "@/components/gst/InvoicePrintSheet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/hooks/useLanguage";
import type { GstInvoice, InvoiceParty } from "@/types";

interface InvoicePrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: GstInvoice | null;
  parties: InvoiceParty[];
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  open,
  onOpenChange,
  invoice,
  parties,
}) => {
  const { t } = useLanguage();

  if (!invoice) return null;

  const party = parties.find(
    (p) => p.id === invoice.partyId || p.name === invoice.partyName
  );
  const deliveryParty = parties.find(
    (p) =>
      p.id === invoice.deliveryToId || p.name === invoice.deliveryToName
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto no-print">
        <DialogHeader>
          <DialogTitle>
            {invoice.invoiceKind === "CASH"
              ? t.gstInvoice.cashInvoice
              : t.gstInvoice.gstInvoice}{" "}
            #{invoice.invoiceNo}
          </DialogTitle>
          <DialogDescription>
            {invoice.partyName} • ₹ {invoice.netAmount.toFixed(2)}
          </DialogDescription>
        </DialogHeader>

        <InvoicePrintSheet
          invoice={invoice}
          party={party}
          deliveryParty={deliveryParty}
          className="rounded-md"
        />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.app.close}
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            {t.app.printReport}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
