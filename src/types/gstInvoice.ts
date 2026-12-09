export type InvoiceKind = "GST" | "CASH";
export type InvoicePaymentStatus = "Pending" | "Paid" | "Partial" | "Cancelled";

export interface InvoiceParty {
  id: string;
  name: string;
  gstin: string;
  address: string;
  phone: string;
  state: string;
}

export interface InvoiceCatalogItem {
  id: string;
  description: string;
  hsnCode: string;
  uom: string;
  defaultRate: number;
  groupName: string;
}

export interface GstInvoiceLineItem {
  id: string;
  description: string;
  hsnCode: string;
  qty: number;
  uom: string;
  rate: number;
  amount: number;
}

export interface GstInvoiceTaxLine {
  id: string;
  taxName: string;
  taxPercent: number;
  value: number;
}

export interface GstInvoice {
  id: string;
  invoiceKind: InvoiceKind;
  invoiceNo: string;
  invoiceDate: string; // YYYY-MM-DD
  invoiceTime: string; // e.g. 12:21:51 PM
  partyId: string;
  partyName: string;
  deliveryToId: string;
  deliveryToName: string;
  orderNo: string;
  noOfCarton: string;
  headerHsnCode: string;
  vehicleNo: string;
  ewayNo: string;
  transportName: string;
  groupName: string;
  items: GstInvoiceLineItem[];
  taxes: GstInvoiceTaxLine[];
  totalQty: number;
  totalRolls: string;
  totalAmount: number;
  gstAmount: number;
  otherChargesSign: "+" | "-";
  otherCharges: number;
  tcsPercent: number;
  tcsAmount: number;
  roundOff: number;
  netAmount: number;
  notes?: string;
  status: InvoicePaymentStatus;
  createdAt: string;
  updatedAt: string;
}
