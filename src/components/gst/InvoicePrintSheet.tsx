import React from "react";
import { formatAmountInWordsINR } from "@/services/gstInvoiceService";
import { settingsService } from "@/services/settingsService";
import type { GstInvoice, InvoiceParty } from "@/types";
import { formatDateDDMMYYYY } from "@/utils/dateFormatter";

interface InvoicePrintSheetProps {
  invoice: GstInvoice;
  party?: InvoiceParty;
  deliveryParty?: InvoiceParty;
  className?: string;
}

export const InvoicePrintSheet: React.FC<InvoicePrintSheetProps> = ({
  invoice,
  party,
  deliveryParty,
  className = "",
}) => {
  const settings = settingsService.get();
  const isCash = invoice.invoiceKind === "CASH";

  return (
    <div
      className={`bg-white text-black border border-slate-300 p-5 sm:p-7 text-xs leading-relaxed ${className}`}
    >
      {/* Top Company Header */}
      <div className="border-b-2 border-slate-800 pb-3 mb-3 flex flex-col sm:flex-row print:flex-row sm:items-start print:items-start sm:justify-between print:justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold tracking-wide uppercase">
            {settings.company.name}
          </h2>
          <p className="text-slate-700 max-w-md">{settings.company.address}</p>
          <p className="text-slate-700">Phone: {settings.company.phone}</p>
        </div>
        <div className="sm:text-right">
          <p className="inline-block border border-slate-800 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            {isCash ? "CASH INVOICE" : "TAX INVOICE"}
          </p>
          <p className="mt-1.5 font-semibold">
            FY 2026-27 • {invoice.groupName || "GENERAL"}
          </p>
        </div>
      </div>

      {/* Party & Invoice Meta Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 border border-slate-300 mb-3">
        <div className="border-b sm:border-b-0 print:border-b-0 sm:border-r print:border-r border-slate-300 p-3 space-y-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Billed To (Party)
            </p>
            <p className="font-bold text-sm">{invoice.partyName || "-"}</p>
            {party?.address && <p className="text-slate-700">{party.address}</p>}
            <div className="flex flex-wrap gap-x-4 text-slate-700">
              {party?.gstin && <span>GSTIN: {party.gstin}</span>}
              {party?.phone && <span>Ph: {party.phone}</span>}
            </div>
            {party?.state && <p className="text-slate-700">State: {party.state}</p>}
          </div>

          <div className="border-t border-slate-200 pt-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Delivery To
            </p>
            <p className="font-semibold">
              {invoice.deliveryToName || invoice.partyName || "-"}
            </p>
            {deliveryParty?.address && (
              <p className="text-slate-700">{deliveryParty.address}</p>
            )}
          </div>
        </div>

        <div className="p-3 grid grid-cols-2 gap-x-3 gap-y-1.5 content-start">
          <div>
            <span className="text-slate-500">Invoice No:</span>{" "}
            <strong className="text-sm">{invoice.invoiceNo}</strong>
          </div>
          <div>
            <span className="text-slate-500">Date:</span>{" "}
            <strong>{formatDateDDMMYYYY(invoice.invoiceDate)}</strong>
          </div>
          <div>
            <span className="text-slate-500">Time:</span>{" "}
            <span>{invoice.invoiceTime || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">Order No:</span>{" "}
            <span>{invoice.orderNo || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">Vehicle No:</span>{" "}
            <span>{invoice.vehicleNo || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">E-Way No:</span>{" "}
            <span>{invoice.ewayNo || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">Transport:</span>{" "}
            <span>{invoice.transportName || "-"}</span>
          </div>
          <div>
            <span className="text-slate-500">No. of Carton:</span>{" "}
            <span>{invoice.noOfCarton || "-"}</span>
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <table className="w-full border-collapse border border-slate-300 mb-3">
        <thead>
          <tr className="bg-slate-100 text-left">
            <th className="border border-slate-300 px-2 py-1.5 w-12 text-center">
              Sl. No
            </th>
            <th className="border border-slate-300 px-2 py-1.5">
              Item Description
            </th>
            <th className="border border-slate-300 px-2 py-1.5 w-24">
              HSN Code
            </th>
            <th className="border border-slate-300 px-2 py-1.5 w-20 text-right">
              Qty
            </th>
            <th className="border border-slate-300 px-2 py-1.5 w-16 text-center">
              UOM
            </th>
            <th className="border border-slate-300 px-2 py-1.5 w-24 text-right">
              Rate
            </th>
            <th className="border border-slate-300 px-2 py-1.5 w-28 text-right">
              Amount (₹)
            </th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, idx) => (
            <tr key={item.id}>
              <td className="border border-slate-300 px-2 py-1.5 text-center">
                {idx + 1}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 font-medium">
                {item.description}
              </td>
              <td className="border border-slate-300 px-2 py-1.5">
                {item.hsnCode || "-"}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                {item.qty}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-center">
                {item.uom}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                {item.rate.toFixed(4)}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold tabular-nums">
                {item.amount.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Tax Breakdown & Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div className="border border-slate-300 p-2.5 flex flex-col justify-between">
          <div>
            <p className="font-bold uppercase text-[10px] tracking-wider text-slate-500 mb-1.5">
              {isCash ? "Notes" : "GST Tax Details"}
            </p>
            {!isCash && invoice.taxes.length > 0 ? (
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-2 py-1 text-left">
                      Tax Name
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      Tax %
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      Value (₹)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.taxes.map((tax) => (
                    <tr key={tax.id}>
                      <td className="border border-slate-300 px-2 py-1">
                        {tax.taxName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">
                        {tax.taxPercent.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">
                        {tax.value.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-slate-600">
                {invoice.notes || "No GST applied (Cash Invoice)."}
              </p>
            )}
          </div>

          <div className="mt-3 pt-2 border-t border-slate-200">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Amount in Words
            </p>
            <p className="font-semibold">
              {formatAmountInWordsINR(invoice.netAmount)}
            </p>
          </div>
        </div>

        <div className="border border-slate-300 p-2.5 space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-600">Total Qty:</span>
            <span>{invoice.totalQty.toFixed(3)}</span>
          </div>
          {invoice.totalRolls && (
            <div className="flex justify-between">
              <span className="text-slate-600">Total Rolls:</span>
              <span>{invoice.totalRolls}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Taxable / Total Amount:</span>
            <span>₹ {invoice.totalAmount.toFixed(2)}</span>
          </div>
          {!isCash && (
            <div className="flex justify-between">
              <span className="text-slate-600">GST Amount:</span>
              <span>₹ {invoice.gstAmount.toFixed(2)}</span>
            </div>
          )}
          {invoice.otherCharges !== 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Other Charges:</span>
              <span>
                {invoice.otherChargesSign} ₹ {invoice.otherCharges.toFixed(2)}
              </span>
            </div>
          )}
          {invoice.tcsAmount !== 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">
                TCS ({invoice.tcsPercent}%):
              </span>
              <span>₹ {invoice.tcsAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Round Off:</span>
            <span>₹ {invoice.roundOff.toFixed(2)}</span>
          </div>
          <div className="flex justify-between border-t-2 border-slate-800 pt-1.5 text-sm font-bold">
            <span>Net Amount:</span>
            <span>₹ {invoice.netAmount.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Footer Signature */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3 border-t border-slate-300">
        <div className="text-[11px] text-slate-600 max-w-md">
          <p className="font-semibold text-slate-800">Declaration:</p>
          <p>
            We declare that this invoice shows the actual price of the goods
            described and that all particulars are true and correct.
          </p>
        </div>
        <div className="text-right">
          <p className="font-bold">For {settings.company.name}</p>
          <p className="mt-8 text-[11px] text-slate-600">
            Authorised Signatory
          </p>
        </div>
      </div>
    </div>
  );
};
