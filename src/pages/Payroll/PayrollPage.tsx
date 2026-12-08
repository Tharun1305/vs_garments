import React, { useMemo, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  History,
  IndianRupee,
  Pencil,
  Printer,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { payrollService } from "@/services/payrollService";
import { settingsService } from "@/services/settingsService";
import type { PayrollRecord, PayrollRun } from "@/types";
import { exportToCSV } from "@/utils/csvExporter";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  getMonthOptions,
  getTodayISO,
} from "@/utils/dateFormatter";

export const PayrollPage: React.FC = () => {
  const { language, t, translateDept, translateDesignation, formatText } =
    useLanguage();
  const { showToast } = useToast();
  const settings = settingsService.get();

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [search, setSearch] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeTab, setActiveTab] = useState("current");

  const [previewRecord, setPreviewRecord] = useState<PayrollRecord | null>(null);
  const [editRecord, setEditRecord] = useState<PayrollRecord | null>(null);
  const [bonusInput, setBonusInput] = useState("0");
  const [advanceInput, setAdvanceInput] = useState("0");
  const [deductionsInput, setDeductionsInput] = useState("0");
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);

  const monthOptions = getMonthOptions(language);
  const currentMonthLabel =
    monthOptions.find((m) => m.value === month)?.label || String(month);

  const currentRun: PayrollRun | undefined = useMemo(() => {
    void refreshTick;
    return payrollService.getRunForPeriod(month, year);
  }, [month, year, refreshTick]);

  const approvedRuns: PayrollRun[] = useMemo(() => {
    void refreshTick;
    return payrollService.getRuns().filter((r) => r.status === "Approved");
  }, [refreshTick]);

  const filteredRecords = useMemo(() => {
    const recs = currentRun?.records || [];
    const q = search.trim().toLowerCase();
    if (!q) return recs;
    return recs.filter(
      (r) =>
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeId.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q)
    );
  }, [currentRun, search]);

  const totals = useMemo(() => {
    const recs = currentRun?.records || [];
    return {
      staffCount: recs.length,
      grossTotal: recs.reduce((s, r) => s + r.grossEarned, 0),
      overtimeBonus: recs.reduce((s, r) => s + r.overtimeAmount + r.bonus, 0),
      totalDeductions: recs.reduce(
        (s, r) => s + r.deductions + r.advanceSalary + r.absentDeduction,
        0
      ),
      netPayable: recs.reduce((s, r) => s + r.netSalary, 0),
    };
  }, [currentRun]);

  const handleGenerate = () => {
    payrollService.generateDraft(month, year);
    setRefreshTick((v) => v + 1);
    showToast(
      formatText(t.payroll.toast.generated, {
        month: currentMonthLabel,
        year,
      }),
      "success"
    );
  };

  const handleOpenEdit = (rec: PayrollRecord) => {
    setEditRecord(rec);
    setBonusInput(String(rec.bonus));
    setAdvanceInput(String(rec.advanceSalary));
    setDeductionsInput(String(rec.deductions));
  };

  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRecord) return;
    payrollService.updateRecordAdjustment(month, year, editRecord.employeeId, {
      bonus: Number(bonusInput) || 0,
      advanceSalary: Number(advanceInput) || 0,
      deductions: Number(deductionsInput) || 0,
    });
    setEditRecord(null);
    setRefreshTick((v) => v + 1);
    showToast(t.payroll.toast.adjusted, "success");
  };

  const handleApproveRun = () => {
    payrollService.approveRun(month, year);
    setApproveConfirmOpen(false);
    setRefreshTick((v) => v + 1);
    showToast(t.payroll.toast.approved, "success");
  };

  const handleExportCSV = () => {
    if (!filteredRecords.length) return;
    exportToCSV(
      `VS_Garments_Payroll_${year}_${String(month).padStart(2, "0")}.csv`,
      [
        t.payroll.table.employeeId,
        t.payroll.table.employeeName,
        t.employees.table.department,
        t.payroll.table.monthlySalary,
        t.payroll.table.workingDays,
        t.payroll.table.presentDays,
        t.payroll.table.paidLeave,
        t.payroll.table.unpaidLeave,
        t.payroll.table.overtime,
        t.payroll.table.deductions,
        t.payroll.table.netSalary,
      ],
      filteredRecords.map((r) => [
        r.employeeId,
        r.employeeName,
        translateDept(r.department),
        r.monthlySalary,
        r.workingDays,
        r.presentDays + r.halfDays * 0.5,
        r.paidLeaveDays,
        r.unpaidLeaveDays + r.absentDays,
        r.overtimeAmount,
        r.deductions + r.advanceSalary,
        r.netSalary,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.payroll.title}
        subtitle={t.payroll.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {currentRun && (
              <Button variant="outline" onClick={handleExportCSV}>
                <Download className="h-4 w-4" />
                {t.app.exportCsv}
              </Button>
            )}
            <Button onClick={handleGenerate}>
              <Calculator className="h-4 w-4" />
              {t.payroll.generatePayroll}
            </Button>
            {currentRun && currentRun.status === "Draft" && (
              <Button
                variant="success"
                onClick={() => setApproveConfirmOpen(true)}
              >
                <CheckCircle2 className="h-4 w-4" />
                {t.payroll.approvePayroll}
              </Button>
            )}
          </div>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="current">
            <IndianRupee className="h-4 w-4" />
            {t.payroll.currentPayrollTab}
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="h-4 w-4" />
            {t.payroll.historyTab}
            {approvedRuns.length > 0 && (
              <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
                {approvedRuns.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="current" className="space-y-5">
          {/* Period & Status Bar */}
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <Label className="mb-1.5 block text-xs uppercase tracking-wider text-muted-foreground">
                      {t.payroll.selectMonth}
                    </Label>
                    <Select
                      value={String(month)}
                      onChange={(e) => setMonth(Number(e.target.value))}
                      className="w-44"
                    >
                      {monthOptions.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label className="mb-1.5 block text-xs uppercase tracking-wider text-muted-foreground">
                      {t.payroll.selectYear}
                    </Label>
                    <Select
                      value={String(year)}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="w-28"
                    >
                      {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
                        (y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        )
                      )}
                    </Select>
                  </div>

                  {currentRun && (
                    <div className="relative w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t.app.searchPlaceholder}
                        className="pl-9"
                      />
                    </div>
                  )}
                </div>

                {currentRun && (
                  <Badge
                    variant={
                      currentRun.status === "Approved" ? "success" : "warning"
                    }
                    className="px-3.5 py-1.5 text-sm"
                  >
                    {currentRun.status === "Approved"
                      ? t.payroll.approvedBadge
                      : t.payroll.draftBadge}
                  </Badge>
                )}
              </div>

              {currentRun && currentRun.status === "Draft" && (
                <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-200">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{t.payroll.manualApprovalRule}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {!currentRun ? (
            <Card>
              <CardContent className="py-10">
                <EmptyState
                  icon={Calculator}
                  title={`${currentMonthLabel} ${year}`}
                  description={t.payroll.previewModal.formulaNote}
                  actionLabel={t.payroll.generatePayroll}
                  onAction={handleGenerate}
                />
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Summary KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="glass-card-interactive">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">
                        {t.payroll.summary.staffCount}
                      </p>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
                        <Users className="h-5 w-5" />
                      </div>
                    </div>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight">
                      {totals.staffCount}
                    </p>
                  </CardContent>
                </Card>

                <Card className="glass-card-interactive">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">
                        {t.payroll.summary.grossTotal}
                      </p>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                        <IndianRupee className="h-5 w-5" />
                      </div>
                    </div>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight">
                      {formatCurrencyINR(totals.grossTotal)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="glass-card-interactive">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">
                        {t.payroll.summary.overtimeBonus}
                      </p>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="h-5 w-5" />
                      </div>
                    </div>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400">
                      {formatCurrencyINR(totals.overtimeBonus)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="glass-card-interactive border-blue-400/40 dark:border-blue-400/25">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">
                        {t.payroll.summary.netPayable}
                      </p>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                    </div>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight text-primary">
                      {formatCurrencyINR(totals.netPayable)}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Payroll Table */}
              <Card>
                <CardContent className="p-0 sm:p-2">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t.payroll.table.employeeId}</TableHead>
                        <TableHead>{t.payroll.table.employeeName}</TableHead>
                        <TableHead>{t.payroll.table.monthlySalary}</TableHead>
                        <TableHead>{t.payroll.table.presentDays}</TableHead>
                        <TableHead>{t.payroll.table.overtime}</TableHead>
                        <TableHead>{t.payroll.table.deductions}</TableHead>
                        <TableHead>{t.payroll.table.netSalary}</TableHead>
                        <TableHead className="text-right">
                          {t.payroll.table.actions}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRecords.map((rec) => (
                        <TableRow key={rec.employeeId}>
                          <TableCell className="font-mono text-sm font-semibold text-primary">
                            {rec.employeeId}
                          </TableCell>
                          <TableCell>
                            <p className="font-semibold text-foreground">
                              {rec.employeeName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {translateDept(rec.department)}
                            </p>
                          </TableCell>
                          <TableCell>
                            {formatCurrencyINR(rec.monthlySalary)}
                          </TableCell>
                          <TableCell>
                            <span className="font-medium">
                              {rec.presentDays + rec.halfDays * 0.5}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              / {rec.workingDays}
                            </span>
                          </TableCell>
                          <TableCell className="text-emerald-600 dark:text-emerald-400 font-medium">
                            +{formatCurrencyINR(rec.overtimeAmount + rec.bonus)}
                          </TableCell>
                          <TableCell className="text-rose-600 dark:text-rose-400">
                            -
                            {formatCurrencyINR(
                              rec.deductions + rec.advanceSalary
                            )}
                          </TableCell>
                          <TableCell className="font-bold text-foreground">
                            {formatCurrencyINR(rec.netSalary)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPreviewRecord(rec)}
                                title={t.payroll.actions.previewSalary}
                              >
                                <Eye className="h-4 w-4" />
                                <span className="hidden xl:inline">
                                  {t.payroll.actions.downloadPayslip}
                                </span>
                              </Button>
                              {currentRun.status === "Draft" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleOpenEdit(rec)}
                                  title={t.payroll.actions.editAdjustment}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>{t.payroll.history.title}</CardTitle>
            </CardHeader>
            <CardContent>
              {approvedRuns.length === 0 ? (
                <EmptyState
                  icon={History}
                  title={t.payroll.history.title}
                  description={t.payroll.history.noHistory}
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.payroll.history.monthYear}</TableHead>
                      <TableHead>{t.payroll.history.employees}</TableHead>
                      <TableHead>{t.payroll.history.totalPaid}</TableHead>
                      <TableHead>{t.payroll.history.approvedAt}</TableHead>
                      <TableHead>{t.payroll.history.approvedBy}</TableHead>
                      <TableHead className="text-right">
                        {t.app.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {approvedRuns.map((run) => {
                      const mLabel =
                        monthOptions.find((m) => m.value === run.month)
                          ?.label || String(run.month);
                      return (
                        <TableRow key={run.id}>
                          <TableCell className="font-semibold">
                            {mLabel} {run.year}
                          </TableCell>
                          <TableCell>{run.totalEmployees}</TableCell>
                          <TableCell className="font-bold text-primary">
                            {formatCurrencyINR(run.totalNetSalary)}
                          </TableCell>
                          <TableCell>
                            {run.approvedAt
                              ? formatDateTimeDDMMYYYY(run.approvedAt)
                              : "—"}
                          </TableCell>
                          <TableCell>{run.approvedBy || "Admin"}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setMonth(run.month);
                                setYear(run.year);
                                setActiveTab("current");
                              }}
                            >
                              {t.payroll.history.viewRun}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Payslip & Salary Preview Modal */}
      <Dialog
        open={Boolean(previewRecord)}
        onOpenChange={(open) => !open && setPreviewRecord(null)}
      >
        <DialogContent className="max-w-2xl print-card">
          {previewRecord && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-primary">
                      {language === "ta"
                        ? settings.company.nameTa
                        : settings.company.name}
                    </p>
                    <DialogTitle className="mt-0.5">
                      {t.payroll.payslip.title} — {currentMonthLabel} {year}
                    </DialogTitle>
                  </div>
                  <Badge
                    variant={
                      previewRecord.status === "Approved"
                        ? "success"
                        : "warning"
                    }
                  >
                    {previewRecord.status === "Approved"
                      ? t.payroll.approvedBadge
                      : t.payroll.draftBadge}
                  </Badge>
                </div>
                <DialogDescription>
                  {t.payroll.payslip.generatedOn}:{" "}
                  {formatDateDDMMYYYY(getTodayISO())}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 rounded-2xl border border-border/60 bg-muted/40 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t.payroll.table.employeeName}
                  </p>
                  <p className="font-bold">
                    {previewRecord.employeeName} ({previewRecord.employeeId})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t.employees.table.department}
                  </p>
                  <p className="font-semibold">
                    {translateDept(previewRecord.department)} •{" "}
                    {translateDesignation(previewRecord.designation)}
                  </p>
                </div>
              </div>

              {/* Attendance Breakdown */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-border/60 p-3 text-center">
                  <p className="text-xs text-muted-foreground">
                    {t.payroll.table.workingDays}
                  </p>
                  <p className="mt-1 text-lg font-bold">
                    {previewRecord.workingDays}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 p-3 text-center">
                  <p className="text-xs text-muted-foreground">
                    {t.payroll.table.presentDays}
                  </p>
                  <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {previewRecord.presentDays + previewRecord.halfDays * 0.5}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 p-3 text-center">
                  <p className="text-xs text-muted-foreground">
                    {t.payroll.table.paidLeave}
                  </p>
                  <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
                    {previewRecord.paidLeaveDays}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 p-3 text-center">
                  <p className="text-xs text-muted-foreground">
                    {t.payroll.table.unpaidLeave}
                  </p>
                  <p className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">
                    {previewRecord.unpaidLeaveDays + previewRecord.absentDays}
                  </p>
                </div>
              </div>

              {/* Earnings vs Deductions */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2.5">
                  <h4 className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    {t.payroll.previewModal.earnings}
                  </h4>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.basicSalary}</span>
                    <span className="font-semibold">
                      {formatCurrencyINR(previewRecord.basicSalary)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.balanceSalary}</span>
                    <span className="font-semibold">
                      {formatCurrencyINR(
                        Math.max(
                          0,
                          previewRecord.grossEarned -
                            previewRecord.basicSalary -
                            previewRecord.overtimeAmount -
                            previewRecord.bonus
                        )
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>
                      {t.payroll.previewModal.overtimePay} (
                      {previewRecord.overtimeHours} {t.app.hrs})
                    </span>
                    <span className="font-semibold">
                      {formatCurrencyINR(previewRecord.overtimeAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.bonus}</span>
                    <span className="font-semibold">
                      {formatCurrencyINR(previewRecord.bonus)}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2.5">
                  <h4 className="text-sm font-bold text-rose-700 dark:text-rose-300">
                    {t.payroll.previewModal.deductions}
                  </h4>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.absentDeduction}</span>
                    <span className="font-semibold">
                      {formatCurrencyINR(previewRecord.absentDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.pfEsiDeductions}</span>
                    <span className="font-semibold">
                      {formatCurrencyINR(previewRecord.deductions)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.advanceSalary}</span>
                    <span className="font-semibold">
                      {formatCurrencyINR(previewRecord.advanceSalary)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-blue-600/15 via-indigo-600/15 to-violet-600/15 border border-blue-500/30 p-4">
                <span className="text-base font-bold">
                  {t.payroll.previewModal.netPayable}
                </span>
                <span className="text-2xl font-extrabold text-primary">
                  {formatCurrencyINR(previewRecord.netSalary)}
                </span>
              </div>

              <DialogFooter className="no-print">
                <Button
                  variant="outline"
                  onClick={() => setPreviewRecord(null)}
                >
                  {t.app.close}
                </Button>
                <Button onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  {t.payroll.payslip.printPayslip}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Adjustments Modal */}
      <Dialog
        open={Boolean(editRecord)}
        onOpenChange={(open) => !open && setEditRecord(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t.payroll.editModal.title}</DialogTitle>
            <DialogDescription>
              {editRecord?.employeeName} ({editRecord?.employeeId})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAdjustment} className="space-y-4">
            <div>
              <Label htmlFor="bonus-input">{t.payroll.editModal.bonus}</Label>
              <Input
                id="bonus-input"
                type="number"
                min="0"
                value={bonusInput}
                onChange={(e) => setBonusInput(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="advance-input">
                {t.payroll.editModal.advanceSalary}
              </Label>
              <Input
                id="advance-input"
                type="number"
                min="0"
                value={advanceInput}
                onChange={(e) => setAdvanceInput(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="deductions-input">
                {t.payroll.editModal.deductions}
              </Label>
              <Input
                id="deductions-input"
                type="number"
                min="0"
                value={deductionsInput}
                onChange={(e) => setDeductionsInput(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditRecord(null)}
              >
                {t.app.cancel}
              </Button>
              <Button type="submit">{t.app.save}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve Payroll Confirmation Dialog */}
      <ConfirmDialog
        open={approveConfirmOpen}
        onOpenChange={setApproveConfirmOpen}
        title={t.payroll.approveDialog.title}
        description={formatText(t.payroll.approveDialog.message, {
          month: currentMonthLabel,
          year,
          count: totals.staffCount,
          total: formatCurrencyINR(totals.netPayable),
        })}
        confirmLabel={t.payroll.approveDialog.confirmButton}
        onConfirm={handleApproveRun}
      />
    </div>
  );
};
