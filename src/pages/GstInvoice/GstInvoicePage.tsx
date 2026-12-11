import React, { useMemo, useState } from "react";
import {
  Building2,
  ClipboardList,
  CreditCard,
  Download,
  FilePlus2,
  Package,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { InvoicePrintModal } from "@/components/gst/InvoicePrintModal";
import { InvoicePrintSheet } from "@/components/gst/InvoicePrintSheet";
import { ItemCatalogModal } from "@/components/gst/ItemCatalogModal";
import { PartyModal } from "@/components/gst/PartyModal";
import { PaymentModal } from "@/components/gst/PaymentModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  INVOICE_GROUP_OPTIONS,
  INVOICE_TRANSPORT_OPTIONS,
  INVOICE_UOM_OPTIONS,
} from "@/data/gstInvoices";
import { useLanguage } from "@/hooks/useLanguage";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useToast } from "@/hooks/useToast";
import {
  getCurrentTime12h,
  gstInvoiceService,
  recalculateInvoiceTotals,
} from "@/services/gstInvoiceService";
import type {
  GstInvoice,
  GstInvoiceLineItem,
  GstInvoiceTaxLine,
  InvoiceCatalogItem,
  InvoiceKind,
  InvoiceParty,
  InvoicePaymentStatus,
} from "@/types";
import { exportToCSV } from "@/utils/csvExporter";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getTodayISO,
} from "@/utils/dateFormatter";

type WorkspaceTab = "gst" | "cash" | "status" | "master";

function makeEmptyLine(defaultHsn = ""): GstInvoiceLineItem {
  return {
    id: `LINE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: "",
    hsnCode: defaultHsn,
    qty: 1,
    uom: "KGS",
    rate: 0,
    amount: 0,
  };
}

function makeDefaultTaxes(kind: InvoiceKind): GstInvoiceTaxLine[] {
  if (kind === "CASH") return [];
  return [
    {
      id: `TAX-C-${Date.now()}`,
      taxName: "CGST @ 2.5%",
      taxPercent: 2.5,
      value: 0,
    },
    {
      id: `TAX-S-${Date.now() + 1}`,
      taxName: "SGST @ 2.5%",
      taxPercent: 2.5,
      value: 0,
    },
  ];
}

const STATUS_BADGE_VARIANT: Record<
  InvoicePaymentStatus,
  "success" | "warning" | "destructive" | "outline"
> = {
  Paid: "success",
  Pending: "warning",
  Partial: "outline",
  Cancelled: "destructive",
};

export const GstInvoicePage: React.FC = () => {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const [refreshTick, setRefreshTick] = useState(0);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("gst");
  const [bottomLeftTab, setBottomLeftTab] = useState<"gst" | "others">("gst");

  // Master data
  const { invoices, parties, catalogItems } = useMemo(() => {
    void refreshTick;
    return {
      invoices: gstInvoiceService.getAll(),
      parties: gstInvoiceService.getParties(),
      catalogItems: gstInvoiceService.getItems(),
    };
  }, [refreshTick]);

  // Invoice draft state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [invoiceKind, setInvoiceKind] = useState<InvoiceKind>("GST");
  const [invoiceNo, setInvoiceNo] = useState<string>(() =>
    gstInvoiceService.getNextInvoiceNo()
  );
  const [invoiceDate, setInvoiceDate] = useState<string>(() => getTodayISO());
  const [invoiceTime, setInvoiceTime] = useState<string>(() =>
    getCurrentTime12h()
  );
  const [partyId, setPartyId] = useState<string>(
    () => parties[0]?.id || ""
  );
  const [partyName, setPartyName] = useState<string>(
    () => parties[0]?.name || ""
  );
  const [deliveryToId, setDeliveryToId] = useState<string>(
    () => parties[0]?.id || ""
  );
  const [deliveryToName, setDeliveryToName] = useState<string>(
    () => parties[0]?.name || ""
  );
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  const [orderNo, setOrderNo] = useState("");
  const [noOfCarton, setNoOfCarton] = useState("");
  const [headerHsnCode, setHeaderHsnCode] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [ewayNo, setEwayNo] = useState("");
  const [transportName, setTransportName] = useState("");
  const [groupName, setGroupName] = useState<string>("YARN");
  const [status, setStatus] = useState<InvoicePaymentStatus>("Pending");
  const [totalRolls, setTotalRolls] = useState("");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<GstInvoiceLineItem[]>(() => [
    makeEmptyLine(),
  ]);
  const [taxes, setTaxes] = useState<GstInvoiceTaxLine[]>(() =>
    makeDefaultTaxes("GST")
  );
  const [otherChargesSign, setOtherChargesSign] = useState<"+" | "-">("+");
  const [otherCharges, setOtherCharges] = useState<number>(0);
  const [tcsPercent, setTcsPercent] = useState<number>(0);
  const [autoRoundOff, setAutoRoundOff] = useState<boolean>(true);
  const [manualRoundOff, setManualRoundOff] = useState<number>(0);

  // Status view filters
  const [statusSearch, setStatusSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"ALL" | InvoiceKind>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<
    "ALL" | InvoicePaymentStatus
  >("ALL");

  // Modals
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printTarget, setPrintTarget] = useState<GstInvoice | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<GstInvoice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GstInvoice | null>(null);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<InvoiceParty | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingCatalogItem, setEditingCatalogItem] =
    useState<InvoiceCatalogItem | null>(null);

  const computed = useMemo(
    () =>
      recalculateInvoiceTotals({
        invoiceKind,
        items,
        taxes,
        otherChargesSign,
        otherCharges,
        tcsPercent,
        autoRoundOff,
        manualRoundOff,
      }),
    [
      invoiceKind,
      items,
      taxes,
      otherChargesSign,
      otherCharges,
      tcsPercent,
      autoRoundOff,
      manualRoundOff,
    ]
  );

  const resetDraft = (kind: InvoiceKind) => {
    const defaultParty = parties[0];
    setEditingId(undefined);
    setInvoiceKind(kind);
    setInvoiceNo(gstInvoiceService.getNextInvoiceNo());
    setInvoiceDate(getTodayISO());
    setInvoiceTime(getCurrentTime12h());
    setPartyId(defaultParty?.id || "");
    setPartyName(defaultParty?.name || "");
    setDeliveryToId(defaultParty?.id || "");
    setDeliveryToName(defaultParty?.name || "");
    setDeliveryTouched(false);
    setOrderNo("");
    setNoOfCarton("");
    setHeaderHsnCode("");
    setVehicleNo("");
    setEwayNo("");
    setTransportName("");
    setGroupName("YARN");
    setStatus("Pending");
    setTotalRolls("");
    setNotes("");
    setItems([makeEmptyLine()]);
    setTaxes(makeDefaultTaxes(kind));
    setOtherChargesSign("+");
    setOtherCharges(0);
    setTcsPercent(0);
    setAutoRoundOff(true);
    setManualRoundOff(0);
    setBottomLeftTab(kind === "CASH" ? "others" : "gst");
  };

  const handleSelectWorkspaceTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    if (tab === "gst" || tab === "cash") {
      const nextKind: InvoiceKind = tab === "cash" ? "CASH" : "GST";
      if (!editingId) {
        setInvoiceKind(nextKind);
        if (nextKind === "CASH") {
          setTaxes([]);
          setBottomLeftTab("others");
        } else {
          if (taxes.length === 0) setTaxes(makeDefaultTaxes("GST"));
          setBottomLeftTab("gst");
        }
      }
    }
  };

  const loadInvoiceForEdit = (inv: GstInvoice) => {
    setEditingId(inv.id);
    setInvoiceKind(inv.invoiceKind);
    setInvoiceNo(inv.invoiceNo);
    setInvoiceDate(inv.invoiceDate);
    setInvoiceTime(inv.invoiceTime);
    setPartyId(inv.partyId);
    setPartyName(inv.partyName);
    setDeliveryToId(inv.deliveryToId);
    setDeliveryToName(inv.deliveryToName);
    setDeliveryTouched(inv.deliveryToId !== inv.partyId);
    setOrderNo(inv.orderNo);
    setNoOfCarton(inv.noOfCarton);
    setHeaderHsnCode(inv.headerHsnCode);
    setVehicleNo(inv.vehicleNo);
    setEwayNo(inv.ewayNo);
    setTransportName(inv.transportName);
    setGroupName(inv.groupName || "YARN");
    setStatus(inv.status);
    setTotalRolls(inv.totalRolls);
    setNotes(inv.notes || "");
    setItems(inv.items.length > 0 ? inv.items : [makeEmptyLine()]);
    setTaxes(inv.taxes);
    setOtherChargesSign(inv.otherChargesSign);
    setOtherCharges(inv.otherCharges);
    setTcsPercent(inv.tcsPercent);
    setAutoRoundOff(false);
    setManualRoundOff(inv.roundOff);
    setBottomLeftTab(inv.invoiceKind === "CASH" ? "others" : "gst");
    setActiveTab(inv.invoiceKind === "CASH" ? "cash" : "gst");
  };

  const handlePartyChange = (selectedId: string) => {
    const found = parties.find((p) => p.id === selectedId);
    setPartyId(selectedId);
    const nextName = found?.name || "";
    setPartyName(nextName);
    if (!deliveryTouched) {
      setDeliveryToId(selectedId);
      setDeliveryToName(nextName);
    }
  };

  const handleDeliveryChange = (selectedId: string) => {
    const found = parties.find((p) => p.id === selectedId);
    setDeliveryTouched(true);
    setDeliveryToId(selectedId);
    setDeliveryToName(found?.name || "");
  };

  const handleItemFieldChange = (
    lineId: string,
    field: keyof GstInvoiceLineItem,
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.id !== lineId) return row;
        if (field === "description") {
          const textVal = String(value);
          const matched = catalogItems.find(
            (cat) => cat.description.toLowerCase() === textVal.trim().toLowerCase()
          );
          if (matched) {
            return {
              ...row,
              description: matched.description,
              hsnCode: matched.hsnCode || row.hsnCode || headerHsnCode,
              uom: matched.uom || row.uom,
              rate: matched.defaultRate,
            };
          }
          return { ...row, description: textVal };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const handleQuickPickCatalogItem = (lineId: string, catalogId: string) => {
    const matched = catalogItems.find((c) => c.id === catalogId);
    if (!matched) return;
    setItems((prev) =>
      prev.map((row) =>
        row.id === lineId
          ? {
              ...row,
              description: matched.description,
              hsnCode: matched.hsnCode || headerHsnCode,
              uom: matched.uom,
              rate: matched.defaultRate,
            }
          : row
      )
    );
    if (!headerHsnCode && matched.hsnCode) {
      setHeaderHsnCode(matched.hsnCode);
    }
    if (matched.groupName) {
      setGroupName(matched.groupName);
    }
  };

  const handleAddLine = () => {
    setItems((prev) => [...prev, makeEmptyLine(headerHsnCode)]);
  };

  const handleRemoveLine = (lineId: string) => {
    setItems((prev) => {
      const next = prev.filter((r) => r.id !== lineId);
      return next.length > 0 ? next : [makeEmptyLine(headerHsnCode)];
    });
  };

  const applyTaxPreset = (preset: "5" | "12" | "18" | "IGST5" | "IGST12" | "IGST18") => {
    const baseId = Date.now();
    if (preset === "5") {
      setTaxes([
        { id: `TAX-${baseId}-1`, taxName: "CGST @ 2.5%", taxPercent: 2.5, value: 0 },
        { id: `TAX-${baseId}-2`, taxName: "SGST @ 2.5%", taxPercent: 2.5, value: 0 },
      ]);
    } else if (preset === "12") {
      setTaxes([
        { id: `TAX-${baseId}-1`, taxName: "CGST @ 6%", taxPercent: 6, value: 0 },
        { id: `TAX-${baseId}-2`, taxName: "SGST @ 6%", taxPercent: 6, value: 0 },
      ]);
    } else if (preset === "18") {
      setTaxes([
        { id: `TAX-${baseId}-1`, taxName: "CGST @ 9%", taxPercent: 9, value: 0 },
        { id: `TAX-${baseId}-2`, taxName: "SGST @ 9%", taxPercent: 9, value: 0 },
      ]);
    } else if (preset === "IGST5") {
      setTaxes([
        { id: `TAX-${baseId}-1`, taxName: "IGST @ 5%", taxPercent: 5, value: 0 },
      ]);
    } else if (preset === "IGST12") {
      setTaxes([
        { id: `TAX-${baseId}-1`, taxName: "IGST @ 12%", taxPercent: 12, value: 0 },
      ]);
    } else {
      setTaxes([
        { id: `TAX-${baseId}-1`, taxName: "IGST @ 18%", taxPercent: 18, value: 0 },
      ]);
    }
  };

  const handleAddTaxRow = () => {
    setTaxes((prev) => [
      ...prev,
      {
        id: `TAX-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        taxName: "CGST @ 2.5%",
        taxPercent: 2.5,
        value: 0,
      },
    ]);
  };

  const handleSaveInvoice = (andPrint = false) => {
    const validItems = computed.items.filter(
      (item) => item.description.trim().length > 0 && item.qty > 0
    );
    if (!invoiceNo.trim()) {
      showToast(t.gstInvoice.toast.invoiceNoRequired, "error");
      return;
    }
    if (!partyName.trim()) {
      showToast(t.gstInvoice.toast.partyRequired, "error");
      return;
    }
    if (validItems.length === 0) {
      showToast(t.gstInvoice.toast.itemsRequired, "error");
      return;
    }

    const finalTotals = recalculateInvoiceTotals({
      invoiceKind,
      items: validItems,
      taxes,
      otherChargesSign,
      otherCharges,
      tcsPercent,
      autoRoundOff,
      manualRoundOff,
    });

    const saved = gstInvoiceService.save({
      id: editingId,
      invoiceKind,
      invoiceNo: invoiceNo.trim(),
      invoiceDate,
      invoiceTime: invoiceTime.trim() || getCurrentTime12h(),
      partyId,
      partyName: partyName.trim(),
      deliveryToId: deliveryToId || partyId,
      deliveryToName: (deliveryToName || partyName).trim(),
      orderNo: orderNo.trim(),
      noOfCarton: noOfCarton.trim(),
      headerHsnCode: headerHsnCode.trim(),
      vehicleNo: vehicleNo.trim().toUpperCase(),
      ewayNo: ewayNo.trim(),
      transportName: transportName.trim().toUpperCase(),
      groupName: groupName.trim(),
      items: finalTotals.items,
      taxes: finalTotals.taxes,
      totalQty: finalTotals.totalQty,
      totalRolls: totalRolls.trim(),
      totalAmount: finalTotals.totalAmount,
      gstAmount: finalTotals.gstAmount,
      otherChargesSign,
      otherCharges: Number(otherCharges) || 0,
      tcsPercent: Number(tcsPercent) || 0,
      tcsAmount: finalTotals.tcsAmount,
      roundOff: finalTotals.roundOff,
      netAmount: finalTotals.netAmount,
      notes: notes.trim(),
      status,
    });

    showToast(
      editingId ? t.gstInvoice.toast.updated : t.gstInvoice.toast.saved,
      "success"
    );
    setRefreshTick((v) => v + 1);

    if (andPrint) {
      setPrintTarget(saved);
      setPrintModalOpen(true);
    }

    if (!editingId) {
      resetDraft(invoiceKind);
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = statusSearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (kindFilter !== "ALL" && inv.invoiceKind !== kindFilter) return false;
      if (paymentFilter !== "ALL" && inv.status !== paymentFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.partyName.toLowerCase().includes(q) ||
        inv.vehicleNo.toLowerCase().includes(q) ||
        inv.ewayNo.toLowerCase().includes(q) ||
        inv.items.some((it) => it.description.toLowerCase().includes(q))
      );
    });
  }, [invoices, statusSearch, kindFilter, paymentFilter]);

  const statusTotals = useMemo(() => {
    let totalTaxable = 0;
    let totalGst = 0;
    let totalNet = 0;
    for (const inv of filteredInvoices) {
      totalTaxable += inv.totalAmount;
      totalGst += inv.gstAmount;
      totalNet += inv.netAmount;
    }
    return { totalTaxable, totalGst, totalNet };
  }, [filteredInvoices]);

  const handleExportInvoicesCSV = () => {
    exportToCSV(
      `gst-invoices-${getTodayISO()}`,
      [
        t.gstInvoice.fields.invoiceNo,
        t.gstInvoice.fields.invoiceDate,
        t.gstInvoice.statusView.type,
        t.gstInvoice.fields.party,
        t.gstInvoice.fields.groupName,
        t.gstInvoice.fields.vehicleNo,
        t.gstInvoice.fields.ewayNo,
        t.gstInvoice.summary.totalQty,
        t.gstInvoice.summary.totalAmount,
        t.gstInvoice.summary.gstAmount,
        t.gstInvoice.summary.netAmount,
        t.gstInvoice.statusView.status,
      ],
      filteredInvoices.map((inv) => [
        inv.invoiceNo,
        formatDateDDMMYYYY(inv.invoiceDate),
        inv.invoiceKind,
        inv.partyName,
        inv.groupName,
        inv.vehicleNo,
        inv.ewayNo,
        inv.totalQty.toFixed(3),
        inv.totalAmount.toFixed(2),
        inv.gstAmount.toFixed(2),
        inv.netAmount.toFixed(2),
        inv.status,
      ])
    );
  };

  return (
    <>
      <div className="space-y-5 no-print">
        <PageHeader
          title={t.gstInvoice.title}
          subtitle={t.gstInvoice.subtitle}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  resetDraft(activeTab === "cash" ? "CASH" : "GST");
                  if (activeTab === "status" || activeTab === "master") {
                    setActiveTab("gst");
                  }
                }}
              >
                <FilePlus2 className="h-4 w-4" />
                {t.gstInvoice.newInvoice}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingParty(null);
                  setPartyModalOpen(true);
                }}
              >
                <UserPlus className="h-4 w-4" />
                {t.gstInvoice.master.addParty}
              </Button>
            </div>
          }
        />

        {/* General Ribbon Navigation: GST Invoice | Cash Invoice | Status View | Parties & Items */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => handleSelectWorkspaceTab(v as WorkspaceTab)}
        >
          <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
            <TabsTrigger value="gst">
              <Receipt className="h-4 w-4 shrink-0" />
              {t.gstInvoice.gstInvoice}
            </TabsTrigger>
            <TabsTrigger value="cash">
              <FilePlus2 className="h-4 w-4 shrink-0" />
              {t.gstInvoice.cashInvoice}
            </TabsTrigger>
            <TabsTrigger value="status">
              <ClipboardList className="h-4 w-4 shrink-0" />
              {t.gstInvoice.statusViewTab} ({invoices.length})
            </TabsTrigger>
            <TabsTrigger value="master">
              <Building2 className="h-4 w-4 shrink-0" />
              {t.gstInvoice.masterTab}
            </TabsTrigger>
          </TabsList>

          {/* GST INVOICE & CASH INVOICE FORM */}
          {(activeTab === "gst" || activeTab === "cash") && (
            <div className="mt-4 space-y-4">
              {editingId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-500/40 bg-blue-500/10 px-4 py-2.5 text-sm">
                  <span className="font-medium text-foreground">
                    {t.gstInvoice.editingBanner} <strong>#{invoiceNo}</strong>
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      resetDraft(activeTab === "cash" ? "CASH" : "GST")
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.gstInvoice.newInvoice}
                  </Button>
                </div>
              )}

              {/* Header Section (Matching Client Desktop App Fields) */}
              <Card>
                <CardHeader className="pb-3 pt-4 flex flex-row items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm sm:text-base font-bold uppercase tracking-wide">
                    <Receipt className="h-4 w-4 text-primary" />
                    {invoiceKind === "CASH"
                      ? t.gstInvoice.cashInvoice
                      : t.gstInvoice.gstInvoice}
                  </CardTitle>
                  <Badge variant={invoiceKind === "CASH" ? "outline" : "default"}>
                    FY 2026-27
                  </Badge>
                </CardHeader>

                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Column 1: Invoice No, Date, Time, Carton */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="inv-no">
                        {t.gstInvoice.fields.invoiceNo}
                      </Label>
                      <Input
                        id="inv-no"
                        value={invoiceNo}
                        onChange={(e) => setInvoiceNo(e.target.value)}
                        placeholder="236"
                        className="font-semibold"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="inv-date">
                        {t.gstInvoice.fields.invoiceDate}
                      </Label>
                      <Input
                        id="inv-date"
                        type="date"
                        value={invoiceDate}
                        onChange={(e) => setInvoiceDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="inv-time">
                        {t.gstInvoice.fields.invoiceTime}
                      </Label>
                      <Input
                        id="inv-time"
                        value={invoiceTime}
                        onChange={(e) => setInvoiceTime(e.target.value)}
                        placeholder="12:21:51 PM"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="inv-carton">
                        {t.gstInvoice.fields.noOfCarton}
                      </Label>
                      <Input
                        id="inv-carton"
                        value={noOfCarton}
                        onChange={(e) => setNoOfCarton(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                  </div>

                  {/* Column 2: Party, Delivery To, Order's No, Transport Name */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="inv-party">
                          {t.gstInvoice.fields.party}
                        </Label>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingParty(null);
                            setPartyModalOpen(true);
                          }}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          + {t.gstInvoice.master.addShort}
                        </button>
                      </div>
                      <Select
                        id="inv-party"
                        value={partyId}
                        onChange={(e) => handlePartyChange(e.target.value)}
                      >
                        <option value="">
                          {t.gstInvoice.fields.selectParty}
                        </option>
                        {parties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="inv-delivery">
                        {t.gstInvoice.fields.deliveryTo}
                      </Label>
                      <Select
                        id="inv-delivery"
                        value={deliveryToId}
                        onChange={(e) => handleDeliveryChange(e.target.value)}
                      >
                        <option value="">
                          {t.gstInvoice.fields.selectParty}
                        </option>
                        {parties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="inv-order">
                        {t.gstInvoice.fields.orderNo}
                      </Label>
                      <Input
                        id="inv-order"
                        value={orderNo}
                        onChange={(e) => setOrderNo(e.target.value)}
                        placeholder="PO / Order No"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="inv-transport">
                        {t.gstInvoice.fields.transportName}
                      </Label>
                      <Input
                        id="inv-transport"
                        list="vsg-transport-list"
                        value={transportName}
                        onChange={(e) => setTransportName(e.target.value)}
                        placeholder="Transport Name"
                      />
                      <datalist id="vsg-transport-list">
                        {INVOICE_TRANSPORT_OPTIONS.map((tr) => (
                          <option key={tr} value={tr} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Column 3: HSN Code, Vehicle No, E-Way No */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="inv-hsn">
                        {t.gstInvoice.fields.hsnCode}
                      </Label>
                      <Input
                        id="inv-hsn"
                        value={headerHsnCode}
                        onChange={(e) => setHeaderHsnCode(e.target.value)}
                        placeholder="520511"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="inv-vehicle">
                        {t.gstInvoice.fields.vehicleNo}
                      </Label>
                      <Input
                        id="inv-vehicle"
                        value={vehicleNo}
                        onChange={(e) => setVehicleNo(e.target.value)}
                        placeholder="TN42AP3679"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="inv-eway">
                        {t.gstInvoice.fields.ewayNo}
                      </Label>
                      <Input
                        id="inv-eway"
                        value={ewayNo}
                        onChange={(e) => setEwayNo(e.target.value)}
                        placeholder="562118854161"
                      />
                    </div>
                  </div>

                  {/* Column 4: Group Name, Payment Status */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="inv-group">
                        {t.gstInvoice.fields.groupName}
                      </Label>
                      <Select
                        id="inv-group"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                      >
                        {INVOICE_GROUP_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="inv-status">
                        {t.gstInvoice.statusView.status}
                      </Label>
                      <Select
                        id="inv-status"
                        value={status}
                        onChange={(e) =>
                          setStatus(e.target.value as InvoicePaymentStatus)
                        }
                      >
                        <option value="Pending">
                          {t.gstInvoice.statuses.Pending}
                        </option>
                        <option value="Paid">
                          {t.gstInvoice.statuses.Paid}
                        </option>
                        <option value="Partial">
                          {t.gstInvoice.statuses.Partial}
                        </option>
                        <option value="Cancelled">
                          {t.gstInvoice.statuses.Cancelled}
                        </option>
                      </Select>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Line Items Grid */}
              <Card className="overflow-hidden">
                <CardHeader className="py-3 flex flex-row items-center justify-between gap-2 border-b border-border">
                  <CardTitle className="text-sm font-bold">
                    {t.gstInvoice.items.sectionTitle}
                  </CardTitle>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingCatalogItem(null);
                        setItemModalOpen(true);
                      }}
                    >
                      <Package className="h-3.5 w-3.5" />
                      {t.gstInvoice.master.addItem}
                    </Button>
                    <Button type="button" size="sm" onClick={handleAddLine}>
                      <Plus className="h-4 w-4" />
                      {t.gstInvoice.items.addRow}
                    </Button>
                  </div>
                </CardHeader>

                <datalist id="vsg-catalog-items">
                  {catalogItems.map((cat) => (
                    <option key={cat.id} value={cat.description} />
                  ))}
                </datalist>

                {isDesktop ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/60">
                          <TableHead className="w-14 text-center">
                            {t.gstInvoice.items.slNo}
                          </TableHead>
                          <TableHead className="min-w-[260px]">
                            {t.gstInvoice.items.description}
                          </TableHead>
                          <TableHead className="w-28">
                            {t.gstInvoice.fields.hsnCode}
                          </TableHead>
                          <TableHead className="w-24 text-right">
                            {t.gstInvoice.items.qty}
                          </TableHead>
                          <TableHead className="w-24">
                            {t.gstInvoice.items.uom}
                          </TableHead>
                          <TableHead className="w-32 text-right">
                            {t.gstInvoice.items.rate}
                          </TableHead>
                          <TableHead className="w-36 text-right">
                            {t.gstInvoice.items.amount}
                          </TableHead>
                          <TableHead className="w-12" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {computed.items.map((row, idx) => (
                          <TableRow key={row.id}>
                            <TableCell className="text-center font-semibold tabular-nums">
                              {idx + 1}
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1.5">
                                <Input
                                  list="vsg-catalog-items"
                                  value={row.description}
                                  onChange={(e) =>
                                    handleItemFieldChange(
                                      row.id,
                                      "description",
                                      e.target.value
                                    )
                                  }
                                  placeholder="30S COTTON YARN COMBED"
                                  className="h-9"
                                />
                                <Select
                                  value=""
                                  onChange={(e) =>
                                    handleQuickPickCatalogItem(
                                      row.id,
                                      e.target.value
                                    )
                                  }
                                  aria-label={t.gstInvoice.items.quickPick}
                                  className="h-9 w-9 px-1 text-xs shrink-0"
                                  title={t.gstInvoice.items.quickPick}
                                >
                                  <option value="">▾</option>
                                  {catalogItems.map((cat) => (
                                    <option key={cat.id} value={cat.id}>
                                      {cat.description}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Input
                                value={row.hsnCode}
                                onChange={(e) =>
                                  handleItemFieldChange(
                                    row.id,
                                    "hsnCode",
                                    e.target.value
                                  )
                                }
                                placeholder="520511"
                                className="h-9"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min={0}
                                step="0.001"
                                value={row.qty}
                                onChange={(e) =>
                                  handleItemFieldChange(
                                    row.id,
                                    "qty",
                                    Number(e.target.value)
                                  )
                                }
                                className="h-9 text-right tabular-nums"
                              />
                            </TableCell>
                            <TableCell>
                              <Select
                                value={row.uom}
                                onChange={(e) =>
                                  handleItemFieldChange(
                                    row.id,
                                    "uom",
                                    e.target.value
                                  )
                                }
                                className="h-9"
                              >
                                {INVOICE_UOM_OPTIONS.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min={0}
                                step="0.0001"
                                value={row.rate}
                                onChange={(e) =>
                                  handleItemFieldChange(
                                    row.id,
                                    "rate",
                                    Number(e.target.value)
                                  )
                                }
                                className="h-9 text-right tabular-nums"
                              />
                            </TableCell>
                            <TableCell className="text-right font-bold tabular-nums">
                              {row.amount.toFixed(2)}
                            </TableCell>
                            <TableCell className="text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveLine(row.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                                aria-label={t.app.delete}
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <CardContent className="p-3 space-y-3">
                    {computed.items.map((row, idx) => (
                      <div
                        key={row.id}
                        className="rounded-lg border border-border bg-muted/20 p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-primary">
                            #{idx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold tabular-nums">
                              ₹ {row.amount.toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(row.id)}
                              className="rounded-md p-1 text-destructive hover:bg-destructive/10"
                              aria-label={t.app.delete}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">
                            {t.gstInvoice.items.description}
                          </Label>
                          <Select
                            value=""
                            onChange={(e) =>
                              handleQuickPickCatalogItem(row.id, e.target.value)
                            }
                            className="h-9 text-xs mb-1.5"
                          >
                            <option value="">
                              {t.gstInvoice.items.quickPick}
                            </option>
                            {catalogItems.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.description}
                              </option>
                            ))}
                          </Select>
                          <Input
                            value={row.description}
                            onChange={(e) =>
                              handleItemFieldChange(
                                row.id,
                                "description",
                                e.target.value
                              )
                            }
                            placeholder="30S COTTON YARN COMBED"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-xs">
                              {t.gstInvoice.fields.hsnCode}
                            </Label>
                            <Input
                              value={row.hsnCode}
                              onChange={(e) =>
                                handleItemFieldChange(
                                  row.id,
                                  "hsnCode",
                                  e.target.value
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">
                              {t.gstInvoice.items.uom}
                            </Label>
                            <Select
                              value={row.uom}
                              onChange={(e) =>
                                handleItemFieldChange(
                                  row.id,
                                  "uom",
                                  e.target.value
                                )
                              }
                            >
                              {INVOICE_UOM_OPTIONS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">
                              {t.gstInvoice.items.qty}
                            </Label>
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              value={row.qty}
                              onChange={(e) =>
                                handleItemFieldChange(
                                  row.id,
                                  "qty",
                                  Number(e.target.value)
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">
                              {t.gstInvoice.items.rate}
                            </Label>
                            <Input
                              type="number"
                              min={0}
                              step="0.0001"
                              value={row.rate}
                              onChange={(e) =>
                                handleItemFieldChange(
                                  row.id,
                                  "rate",
                                  Number(e.target.value)
                                )
                              }
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                )}
              </Card>

              {/* Bottom Split: GST / Others (Left) & Totals Summary (Right) */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left: GST & Others */}
                <Card className="lg:col-span-6">
                  <CardContent className="p-4">
                    <Tabs
                      value={bottomLeftTab}
                      onValueChange={(v) =>
                        setBottomLeftTab(v as "gst" | "others")
                      }
                    >
                      <TabsList className="mb-3">
                        <TabsTrigger value="gst" disabled={invoiceKind === "CASH"}>
                          {t.gstInvoice.tax.gstTab}
                        </TabsTrigger>
                        <TabsTrigger value="others">
                          {t.gstInvoice.tax.othersTab}
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="gst" className="space-y-3 mt-0">
                        {invoiceKind === "CASH" ? (
                          <p className="py-6 text-center text-sm text-muted-foreground">
                            {t.gstInvoice.tax.cashNoGstNote}
                          </p>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => applyTaxPreset("5")}
                              >
                                5% (2.5+2.5)
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => applyTaxPreset("12")}
                              >
                                12% (6+6)
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => applyTaxPreset("18")}
                              >
                                18% (9+9)
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => applyTaxPreset("IGST5")}
                              >
                                IGST 5%
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => applyTaxPreset("IGST12")}
                              >
                                IGST 12%
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2 text-xs ml-auto"
                                onClick={handleAddTaxRow}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                {t.gstInvoice.tax.addTax}
                              </Button>
                            </div>

                            <div className="overflow-x-auto rounded-lg border border-border">
                              <Table>
                                <TableHeader>
                                  <TableRow className="bg-muted/60">
                                    <TableHead className="w-12 text-center">
                                      {t.gstInvoice.items.slNo}
                                    </TableHead>
                                    <TableHead>
                                      {t.gstInvoice.tax.taxName}
                                    </TableHead>
                                    <TableHead className="w-24 text-right">
                                      {t.gstInvoice.tax.taxPercent}
                                    </TableHead>
                                    <TableHead className="w-28 text-right">
                                      {t.gstInvoice.tax.value}
                                    </TableHead>
                                    <TableHead className="w-10" />
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {computed.taxes.length === 0 ? (
                                    <TableRow>
                                      <TableCell
                                        colSpan={5}
                                        className="text-center text-muted-foreground py-4"
                                      >
                                        {t.gstInvoice.tax.noTaxRows}
                                      </TableCell>
                                    </TableRow>
                                  ) : (
                                    computed.taxes.map((tax, idx) => (
                                      <TableRow key={tax.id}>
                                        <TableCell className="text-center tabular-nums">
                                          {idx + 1}
                                        </TableCell>
                                        <TableCell>
                                          <Input
                                            value={tax.taxName}
                                            onChange={(e) =>
                                              setTaxes((prev) =>
                                                prev.map((tr) =>
                                                  tr.id === tax.id
                                                    ? {
                                                        ...tr,
                                                        taxName: e.target.value,
                                                      }
                                                    : tr
                                                )
                                              )
                                            }
                                            className="h-8"
                                          />
                                        </TableCell>
                                        <TableCell>
                                          <Input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={tax.taxPercent}
                                            onChange={(e) => {
                                              const pct = Number(e.target.value);
                                              setTaxes((prev) =>
                                                prev.map((tr) =>
                                                  tr.id === tax.id
                                                    ? { ...tr, taxPercent: pct }
                                                    : tr
                                                )
                                              );
                                            }}
                                            className="h-8 text-right tabular-nums"
                                          />
                                        </TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums">
                                          {tax.value.toFixed(2)}
                                        </TableCell>
                                        <TableCell>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setTaxes((prev) =>
                                                prev.filter(
                                                  (tr) => tr.id !== tax.id
                                                )
                                              )
                                            }
                                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-border hover:bg-destructive/10 hover:text-destructive"
                                            aria-label={t.app.delete}
                                          >
                                            <X className="h-3.5 w-3.5" />
                                          </button>
                                        </TableCell>
                                      </TableRow>
                                    ))
                                  )}
                                </TableBody>
                              </Table>
                            </div>
                          </>
                        )}
                      </TabsContent>

                      <TabsContent value="others" className="space-y-3 mt-0">
                        <div className="space-y-1.5">
                          <Label htmlFor="inv-notes">
                            {t.gstInvoice.tax.notesLabel}
                          </Label>
                          <Textarea
                            id="inv-notes"
                            rows={4}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder={t.gstInvoice.tax.notesPlaceholder}
                          />
                        </div>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>

                {/* Right: Summary Totals Panel (Matching Client App) */}
                <Card className="lg:col-span-6">
                  <CardContent className="p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t.gstInvoice.summary.totalQty}
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {computed.totalQty.toFixed(3)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t.gstInvoice.summary.totalAmount}
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {computed.totalAmount.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <Label
                          htmlFor="inv-rolls"
                          className="text-xs text-muted-foreground shrink-0"
                        >
                          {t.gstInvoice.summary.totalRolls}
                        </Label>
                        <Input
                          id="inv-rolls"
                          value={totalRolls}
                          onChange={(e) => setTotalRolls(e.target.value)}
                          placeholder="0"
                          className="h-8 w-28 text-right tabular-nums"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t.gstInvoice.summary.gstAmount}
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {computed.gstAmount.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground shrink-0">
                          {t.gstInvoice.summary.otherCharges}
                        </span>
                        <div className="flex items-center gap-1">
                          <Select
                            value={otherChargesSign}
                            onChange={(e) =>
                              setOtherChargesSign(e.target.value as "+" | "-")
                            }
                            className="h-8 w-14 px-1.5 text-center font-bold"
                          >
                            <option value="+">+</option>
                            <option value="-">-</option>
                          </Select>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={otherCharges}
                            onChange={(e) =>
                              setOtherCharges(Number(e.target.value) || 0)
                            }
                            className="h-8 w-24 text-right tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-muted-foreground">
                            {t.gstInvoice.summary.roundOff}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAutoRoundOff((v) => !v)}
                            className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            ({autoRoundOff ? "Auto" : "Manual"})
                          </button>
                        </div>
                        {autoRoundOff ? (
                          <span className="text-sm font-semibold tabular-nums px-2">
                            {computed.roundOff.toFixed(2)}
                          </span>
                        ) : (
                          <Input
                            type="number"
                            step="0.01"
                            value={manualRoundOff}
                            onChange={(e) =>
                              setManualRoundOff(Number(e.target.value) || 0)
                            }
                            className="h-8 w-24 text-right tabular-nums"
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground shrink-0">
                          {t.gstInvoice.summary.tcsPercent}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={tcsPercent}
                            onChange={(e) =>
                              setTcsPercent(Number(e.target.value) || 0)
                            }
                            className="h-8 w-16 text-right tabular-nums"
                          />
                          <span className="text-xs font-semibold tabular-nums min-w-[56px] text-right">
                            {computed.tcsAmount.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#3478F6]/50 bg-[#3478F6]/10 px-3 py-2">
                        <span className="text-xs font-bold text-foreground">
                          {t.gstInvoice.summary.netAmount}
                        </span>
                        <span className="text-base sm:text-lg font-bold text-foreground tabular-nums">
                          {formatCurrencyINR(computed.netAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          resetDraft(activeTab === "cash" ? "CASH" : "GST")
                        }
                      >
                        <RotateCcw className="h-4 w-4" />
                        {t.app.reset}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => handleSaveInvoice(false)}
                      >
                        <Save className="h-4 w-4" />
                        {editingId
                          ? t.gstInvoice.updateInvoice
                          : t.gstInvoice.saveInvoice}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleSaveInvoice(true)}
                      >
                        <Printer className="h-4 w-4" />
                        {t.gstInvoice.saveAndPrint}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* STATUS VIEW TAB */}
          <TabsContent value="status" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Card>
                <CardContent className="p-4 flex items-center justify-between sm:block">
                  <p className="text-xs text-muted-foreground">
                    {t.gstInvoice.summary.totalAmount}
                  </p>
                  <p className="sm:mt-1 text-lg sm:text-xl font-bold tabular-nums">
                    {formatCurrencyINR(statusTotals.totalTaxable)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 flex items-center justify-between sm:block">
                  <p className="text-xs text-muted-foreground">
                    {t.gstInvoice.summary.gstAmount}
                  </p>
                  <p className="sm:mt-1 text-lg sm:text-xl font-bold tabular-nums">
                    {formatCurrencyINR(statusTotals.totalGst)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 flex items-center justify-between sm:block">
                  <p className="text-xs text-muted-foreground">
                    {t.gstInvoice.summary.netAmount}
                  </p>
                  <p className="sm:mt-1 text-lg sm:text-xl font-bold text-primary tabular-nums">
                    {formatCurrencyINR(statusTotals.totalNet)}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-4 grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="relative md:col-span-5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={statusSearch}
                    onChange={(e) => setStatusSearch(e.target.value)}
                    placeholder={t.gstInvoice.statusView.searchPlaceholder}
                    className="pl-9"
                  />
                </div>
                <div className="md:col-span-2">
                  <Select
                    value={kindFilter}
                    onChange={(e) =>
                      setKindFilter(e.target.value as "ALL" | InvoiceKind)
                    }
                  >
                    <option value="ALL">{t.app.all}</option>
                    <option value="GST">{t.gstInvoice.gstInvoice}</option>
                    <option value="CASH">{t.gstInvoice.cashInvoice}</option>
                  </Select>
                </div>
                <div className="md:col-span-3">
                  <Select
                    value={paymentFilter}
                    onChange={(e) =>
                      setPaymentFilter(
                        e.target.value as "ALL" | InvoicePaymentStatus
                      )
                    }
                  >
                    <option value="ALL">{t.employees.allStatuses}</option>
                    <option value="Pending">
                      {t.gstInvoice.statuses.Pending}
                    </option>
                    <option value="Paid">{t.gstInvoice.statuses.Paid}</option>
                    <option value="Partial">
                      {t.gstInvoice.statuses.Partial}
                    </option>
                    <option value="Cancelled">
                      {t.gstInvoice.statuses.Cancelled}
                    </option>
                  </Select>
                </div>
                <div className="md:col-span-2 flex justify-end">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={handleExportInvoicesCSV}
                  >
                    <Download className="h-4 w-4" />
                    {t.app.exportCsv}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {filteredInvoices.length === 0 ? (
              <EmptyState icon={Receipt} title={t.app.noData} />
            ) : isDesktop ? (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.gstInvoice.fields.invoiceNo}</TableHead>
                      <TableHead>{t.gstInvoice.fields.invoiceDate}</TableHead>
                      <TableHead>{t.gstInvoice.statusView.type}</TableHead>
                      <TableHead>{t.gstInvoice.fields.party}</TableHead>
                      <TableHead className="text-right">
                        {t.gstInvoice.summary.totalQty}
                      </TableHead>
                      <TableHead className="text-right">
                        {t.gstInvoice.summary.gstAmount}
                      </TableHead>
                      <TableHead className="text-right">
                        {t.gstInvoice.summary.netAmount}
                      </TableHead>
                      <TableHead>{t.gstInvoice.statusView.status}</TableHead>
                      <TableHead className="text-right">
                        {t.app.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell className="font-bold text-primary">
                          #{inv.invoiceNo}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatDateDDMMYYYY(inv.invoiceDate)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              inv.invoiceKind === "CASH" ? "outline" : "default"
                            }
                          >
                            {inv.invoiceKind}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold">{inv.partyName}</p>
                          <p className="text-xs text-muted-foreground">
                            {inv.items[0]?.description}
                            {inv.items.length > 1
                              ? ` (+${inv.items.length - 1})`
                              : ""}
                          </p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {inv.totalQty.toFixed(3)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrencyINR(inv.gstAmount)}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatCurrencyINR(inv.netAmount)}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={inv.status}
                            onChange={(e) => {
                              gstInvoiceService.updateStatus(
                                inv.id,
                                e.target.value as InvoicePaymentStatus
                              );
                              setRefreshTick((v) => v + 1);
                            }}
                            className="h-8 w-28 text-xs"
                          >
                            <option value="Pending">
                              {t.gstInvoice.statuses.Pending}
                            </option>
                            <option value="Paid">
                              {t.gstInvoice.statuses.Paid}
                            </option>
                            <option value="Partial">
                              {t.gstInvoice.statuses.Partial}
                            </option>
                            <option value="Cancelled">
                              {t.gstInvoice.statuses.Cancelled}
                            </option>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setPaymentTarget(inv)}
                              title="Record Payment"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setPrintTarget(inv);
                                setPrintModalOpen(true);
                              }}
                              title={t.app.printReport}
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => loadInvoiceForEdit(inv)}
                              title={t.app.edit}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive border-destructive/30 hover:bg-destructive/10"
                              onClick={() => setDeleteTarget(inv)}
                              title={t.app.delete}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredInvoices.map((inv) => (
                  <Card key={inv.id} className="cv-card">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-primary">
                              #{inv.invoiceNo}
                            </span>
                            <Badge variant="outline">{inv.invoiceKind}</Badge>
                            <Badge variant={STATUS_BADGE_VARIANT[inv.status]}>
                              {t.gstInvoice.statuses[inv.status]}
                            </Badge>
                          </div>
                          <p className="mt-1 font-semibold text-sm">
                            {inv.partyName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateDDMMYYYY(inv.invoiceDate)} •{" "}
                            {inv.items[0]?.description}
                          </p>
                        </div>
                        <p className="font-bold text-base tabular-nums">
                          {formatCurrencyINR(inv.netAmount)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => {
                            setPrintTarget(inv);
                            setPrintModalOpen(true);
                          }}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          {t.app.printReport}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="flex-1"
                          onClick={() => loadInvoiceForEdit(inv)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {t.app.edit}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => setDeleteTarget(inv)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* MASTER DATA TAB: PARTIES & ITEMS */}
          <TabsContent value="master" className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Parties Master */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <CardTitle className="text-base font-bold">
                    {t.gstInvoice.master.partiesTitle} ({parties.length})
                  </CardTitle>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingParty(null);
                      setPartyModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    {t.gstInvoice.master.addParty}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {parties.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.gstin ? `GSTIN: ${p.gstin}` : "No GSTIN"}
                          {p.phone ? ` • ${p.phone}` : ""}
                        </p>
                        {p.address && (
                          <p className="text-xs text-muted-foreground mt-0.5 break-words">
                            {p.address}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingParty(p);
                            setPartyModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {parties.length > 1 && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive border-destructive/30"
                            onClick={() => {
                              gstInvoiceService.removeParty(p.id);
                              setRefreshTick((v) => v + 1);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Items Master */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <CardTitle className="text-base font-bold">
                    {t.gstInvoice.master.itemsTitle} ({catalogItems.length})
                  </CardTitle>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingCatalogItem(null);
                      setItemModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    {t.gstInvoice.master.addItem}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {catalogItems.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm">
                          {cat.description}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          HSN: {cat.hsnCode || "-"} • {cat.uom} • ₹{" "}
                          {cat.defaultRate.toFixed(2)} • {cat.groupName}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingCatalogItem(cat);
                            setItemModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {catalogItems.length > 1 && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive border-destructive/30"
                            onClick={() => {
                              gstInvoiceService.removeItem(cat.id);
                              setRefreshTick((v) => v + 1);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Modals */}
        <PaymentModal
          open={Boolean(paymentTarget)}
          onOpenChange={(open) => {
            if (!open) setPaymentTarget(null);
          }}
          invoice={paymentTarget}
          onRecorded={() => setRefreshTick((v) => v + 1)}
        />

        <InvoicePrintModal
          open={printModalOpen}
          onOpenChange={setPrintModalOpen}
          invoice={printTarget}
          parties={parties}
        />

        <PartyModal
          open={partyModalOpen}
          onOpenChange={setPartyModalOpen}
          party={editingParty}
          onSaved={(saved) => {
            setRefreshTick((v) => v + 1);
            if (!editingParty) {
              setPartyId(saved.id);
              setPartyName(saved.name);
              if (!deliveryTouched) {
                setDeliveryToId(saved.id);
                setDeliveryToName(saved.name);
              }
            }
          }}
        />

        <ItemCatalogModal
          open={itemModalOpen}
          onOpenChange={setItemModalOpen}
          item={editingCatalogItem}
          onSaved={() => setRefreshTick((v) => v + 1)}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          title={t.gstInvoice.deleteTitle}
          description={
            deleteTarget
              ? `${deleteTarget.partyName} (#${deleteTarget.invoiceNo})`
              : ""
          }
          confirmLabel={t.app.delete}
          variant="destructive"
          onConfirm={() => {
            if (!deleteTarget) return;
            gstInvoiceService.remove(deleteTarget.id);
            showToast(t.gstInvoice.toast.deleted, "success");
            setDeleteTarget(null);
            setRefreshTick((v) => v + 1);
          }}
        />
      </div>

      {/* Dedicated A4 Print Output (visible only when window.print() is triggered) */}
      <div className="hidden print-only">
        {(() => {
          const fallbackDraft: GstInvoice = {
            id: editingId || "DRAFT",
            invoiceKind,
            invoiceNo,
            invoiceDate,
            invoiceTime,
            partyId,
            partyName,
            deliveryToId,
            deliveryToName,
            orderNo,
            noOfCarton,
            headerHsnCode,
            vehicleNo,
            ewayNo,
            transportName,
            groupName,
            items: computed.items,
            taxes: computed.taxes,
            totalQty: computed.totalQty,
            totalRolls,
            totalAmount: computed.totalAmount,
            gstAmount: computed.gstAmount,
            otherChargesSign,
            otherCharges,
            tcsPercent,
            tcsAmount: computed.tcsAmount,
            roundOff: computed.roundOff,
            netAmount: computed.netAmount,
            notes,
            status,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const activePrintInvoice = printTarget || fallbackDraft;
          return (
            <InvoicePrintSheet
              invoice={activePrintInvoice}
              party={parties.find(
                (p) =>
                  p.id === activePrintInvoice.partyId ||
                  p.name === activePrintInvoice.partyName
              )}
              deliveryParty={parties.find(
                (p) =>
                  p.id === activePrintInvoice.deliveryToId ||
                  p.name === activePrintInvoice.deliveryToName
              )}
            />
          );
        })()}
      </div>
    </>
  );
};
