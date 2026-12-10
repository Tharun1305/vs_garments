import {
  INITIAL_GST_INVOICES,
  INITIAL_INVOICE_ITEMS,
  INITIAL_INVOICE_PARTIES,
} from "@/data/gstInvoices";
import { apiRequest, syncMutation } from "@/services/apiClient";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type {
  GstInvoice,
  GstInvoiceLineItem,
  GstInvoiceTaxLine,
  InvoiceCatalogItem,
  InvoiceKind,
  InvoiceParty,
  InvoicePaymentStatus,
} from "@/types";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function getCurrentTime12h(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

export function recalculateInvoiceTotals(params: {
  invoiceKind: InvoiceKind;
  items: GstInvoiceLineItem[];
  taxes: GstInvoiceTaxLine[];
  otherChargesSign: "+" | "-";
  otherCharges: number;
  tcsPercent: number;
  autoRoundOff?: boolean;
  manualRoundOff?: number;
}): {
  items: GstInvoiceLineItem[];
  taxes: GstInvoiceTaxLine[];
  totalQty: number;
  totalAmount: number;
  gstAmount: number;
  tcsAmount: number;
  roundOff: number;
  netAmount: number;
} {
  const normalizedItems = params.items.map((item) => {
    const qty = Number(item.qty) || 0;
    const rate = Number(item.rate) || 0;
    const amount = round2(qty * rate);
    return { ...item, qty, rate, amount };
  });

  const totalQty = round3(
    normalizedItems.reduce((sum, item) => sum + item.qty, 0)
  );
  const totalAmount = round2(
    normalizedItems.reduce((sum, item) => sum + item.amount, 0)
  );

  const normalizedTaxes =
    params.invoiceKind === "CASH"
      ? []
      : params.taxes.map((tax) => {
          const pct = Number(tax.taxPercent) || 0;
          const value = round2((totalAmount * pct) / 100);
          return { ...tax, taxPercent: pct, value };
        });

  const gstAmount = round2(
    normalizedTaxes.reduce((sum, tax) => sum + tax.value, 0)
  );

  const signedOtherCharges =
    (params.otherChargesSign === "-" ? -1 : 1) *
    (Number(params.otherCharges) || 0);

  const tcsPct = Number(params.tcsPercent) || 0;
  const tcsBase = totalAmount + gstAmount;
  const tcsAmount = round2((tcsBase * tcsPct) / 100);

  const preRoundNet = round2(
    totalAmount + gstAmount + signedOtherCharges + tcsAmount
  );

  const roundOff =
    params.autoRoundOff === false
      ? round2(Number(params.manualRoundOff) || 0)
      : round2(Math.round(preRoundNet) - preRoundNet);

  const netAmount = round2(preRoundNet + roundOff);

  return {
    items: normalizedItems,
    taxes: normalizedTaxes,
    totalQty,
    totalAmount,
    gstAmount,
    tcsAmount,
    roundOff,
    netAmount,
  };
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function threeDigitsToWords(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(" ");
}

export function formatAmountInWordsINR(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  if (rounded === 0) return "Rupees Zero Only";

  const crore = Math.floor(rounded / 10000000);
  const lakh = Math.floor((rounded % 10000000) / 100000);
  const thousand = Math.floor((rounded % 100000) / 1000);
  const rest = rounded % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${twoDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  return `Rupees ${parts.join(" ")} Only`;
}

export const gstInvoiceService = {
  getAll(): GstInvoice[] {
    return storageService
      .get<GstInvoice[]>(STORAGE_KEYS.GST_INVOICES, () => INITIAL_GST_INVOICES)
      .slice()
      .sort((a, b) => {
        const numDiff = Number(b.invoiceNo) - Number(a.invoiceNo);
        if (!Number.isNaN(numDiff) && numDiff !== 0) return numDiff;
        return b.invoiceDate.localeCompare(a.invoiceDate);
      });
  },

  getById(id: string): GstInvoice | undefined {
    return this.getAll().find((inv) => inv.id === id);
  },

  getNextInvoiceNo(): string {
    const all = this.getAll();
    const maxNum = all.reduce((max, inv) => {
      const n = parseInt(inv.invoiceNo.replace(/\D/g, ""), 10);
      return Number.isNaN(n) ? max : Math.max(max, n);
    }, 236);
    return String(maxNum + 1);
  },

  save(
    payload: Omit<GstInvoice, "id" | "createdAt" | "updatedAt"> & {
      id?: string;
    }
  ): GstInvoice {
    const all = storageService.get<GstInvoice[]>(
      STORAGE_KEYS.GST_INVOICES,
      () => INITIAL_GST_INVOICES
    );
    const nowIso = new Date().toISOString();
    const existingIdx = payload.id
      ? all.findIndex((inv) => inv.id === payload.id)
      : -1;

    if (existingIdx >= 0) {
      const updated: GstInvoice = {
        ...all[existingIdx],
        ...payload,
        id: all[existingIdx].id,
        updatedAt: nowIso,
      };
      const next = [...all];
      next[existingIdx] = updated;
      storageService.set(STORAGE_KEYS.GST_INVOICES, next);
      syncMutation("/billing/invoices", {
        method: "POST",
        body: JSON.stringify(updated),
      });
      return updated;
    }

    const created: GstInvoice = {
      ...payload,
      id: `INV-${payload.invoiceNo}-${Date.now().toString().slice(-4)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    storageService.set(STORAGE_KEYS.GST_INVOICES, [created, ...all]);
    syncMutation("/billing/invoices", {
      method: "POST",
      body: JSON.stringify(created),
    });
    return created;
  },

  updateStatus(id: string, status: InvoicePaymentStatus): GstInvoice | null {
    const all = storageService.get<GstInvoice[]>(
      STORAGE_KEYS.GST_INVOICES,
      () => INITIAL_GST_INVOICES
    );
    let updated: GstInvoice | null = null;
    const next = all.map((inv) => {
      if (inv.id === id) {
        updated = { ...inv, status, updatedAt: new Date().toISOString() };
        return updated;
      }
      return inv;
    });
    if (updated) {
      storageService.set(STORAGE_KEYS.GST_INVOICES, next);
      syncMutation("/billing/invoices", {
        method: "POST",
        body: JSON.stringify(updated),
      });
    }
    return updated;
  },

  remove(id: string): void {
    const all = storageService.get<GstInvoice[]>(
      STORAGE_KEYS.GST_INVOICES,
      () => INITIAL_GST_INVOICES
    );
    storageService.set(
      STORAGE_KEYS.GST_INVOICES,
      all.filter((inv) => inv.id !== id)
    );
    syncMutation(`/billing/invoices/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  async recordPaymentAsync(input: {
    invoiceId: string;
    paymentDate: string;
    amount: number;
    paymentMode?: string;
    referenceNo?: string;
    notes?: string;
  }): Promise<{ id: string; invoiceId: string; paidTotal: number; status: InvoicePaymentStatus }> {
    const res = await apiRequest<{
      id: string;
      invoiceId: string;
      paidTotal: number;
      status: InvoicePaymentStatus;
    }>("/billing/payments", {
      method: "POST",
      body: JSON.stringify(input),
    });

    const all = storageService.get<GstInvoice[]>(
      STORAGE_KEYS.GST_INVOICES,
      () => INITIAL_GST_INVOICES
    );
    const next = all.map((inv) =>
      inv.id === input.invoiceId
        ? { ...inv, status: res.status, updatedAt: new Date().toISOString() }
        : inv
    );
    storageService.set(STORAGE_KEYS.GST_INVOICES, next);
    return res;
  },

  getParties(): InvoiceParty[] {
    return storageService.get<InvoiceParty[]>(
      STORAGE_KEYS.GST_PARTIES,
      () => INITIAL_INVOICE_PARTIES
    );
  },

  saveParty(
    payload: Omit<InvoiceParty, "id"> & { id?: string }
  ): InvoiceParty {
    const all = this.getParties();
    if (payload.id) {
      const updated: InvoiceParty = { ...payload, id: payload.id };
      storageService.set(
        STORAGE_KEYS.GST_PARTIES,
        all.map((p) => (p.id === payload.id ? updated : p))
      );
      syncMutation("/billing/parties", {
        method: "POST",
        body: JSON.stringify(updated),
      });
      return updated;
    }
    const created: InvoiceParty = {
      ...payload,
      id: `PARTY-${Date.now().toString().slice(-5)}`,
    };
    storageService.set(STORAGE_KEYS.GST_PARTIES, [...all, created]);
    syncMutation("/billing/parties", {
      method: "POST",
      body: JSON.stringify(created),
    });
    return created;
  },

  removeParty(id: string): void {
    const all = this.getParties();
    storageService.set(
      STORAGE_KEYS.GST_PARTIES,
      all.filter((p) => p.id !== id)
    );
    syncMutation(`/billing/parties/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  getItems(): InvoiceCatalogItem[] {
    return storageService.get<InvoiceCatalogItem[]>(
      STORAGE_KEYS.GST_ITEMS,
      () => INITIAL_INVOICE_ITEMS
    );
  },

  saveItem(
    payload: Omit<InvoiceCatalogItem, "id"> & { id?: string }
  ): InvoiceCatalogItem {
    const all = this.getItems();
    if (payload.id) {
      const updated: InvoiceCatalogItem = { ...payload, id: payload.id };
      storageService.set(
        STORAGE_KEYS.GST_ITEMS,
        all.map((it) => (it.id === payload.id ? updated : it))
      );
      syncMutation("/billing/items", {
        method: "POST",
        body: JSON.stringify(updated),
      });
      return updated;
    }
    const created: InvoiceCatalogItem = {
      ...payload,
      id: `ITEM-${Date.now().toString().slice(-5)}`,
    };
    storageService.set(STORAGE_KEYS.GST_ITEMS, [...all, created]);
    syncMutation("/billing/items", {
      method: "POST",
      body: JSON.stringify(created),
    });
    return created;
  },

  removeItem(id: string): void {
    const all = this.getItems();
    storageService.set(
      STORAGE_KEYS.GST_ITEMS,
      all.filter((it) => it.id !== id)
    );
    syncMutation(`/billing/items/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  reset(): void {
    storageService.set(STORAGE_KEYS.GST_INVOICES, INITIAL_GST_INVOICES);
    storageService.set(STORAGE_KEYS.GST_PARTIES, INITIAL_INVOICE_PARTIES);
    storageService.set(STORAGE_KEYS.GST_ITEMS, INITIAL_INVOICE_ITEMS);
  },
};
