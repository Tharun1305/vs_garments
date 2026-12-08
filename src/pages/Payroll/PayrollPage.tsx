import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Calculator,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  History,
  IndianRupee,
  Pencil,
  Printer,
  Search,
  ShieldAlert,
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
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  getMonthName,
  getMonthOptions,
  getTodayISO,
} from "@/utils/dateFormatter";

export const PayrollPage: React.FC = () => {
  const { language, t, translateDept, translateDesignation, formatText } =
    useLanguage();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [activeTab, setActiveTab] = useState<"current" | "history">("current");
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [refreshTick, setRefreshTick] = useState(0);

  // Modals
  const [previewRecord, setPreviewRecord] = useState<PayrollRecord | null>(
    null
  );
  const [payslipRecord, setPayslipRecord] = useState<PayrollRecord | null>(
    null
  );
  const [editingRecord, setEditingRecord] = useState<PayrollRecord | null>(
    null
  );
  const [bonusInput, setBonusInput] = useState("0");
  const [advanceInput, setAdvanceInput] = useState("0");
  const [deductionsInput, setDeductionsInput] = useState("0");
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);

  const settings = settingsService.get();

  // Trigger generate automatically if navigated via Dashboard quick action
  useEffect(() => {
    if (searchParams.get("action") === "generate") {
      payrollService.generateForMonth(selectedMonth, selectedYear);
      setRefreshTick((v) => v + 1);
      setSearchParams({});
    }
  }, [searchParams, selectedMonth, selectedYear, setSearchParams]);

  const { currentRun, allRuns } = useMemo(() => {
    void refreshTick;
    const runs = payrollService.getAllRuns();
    const match = runs.find(
      (r) => r.month === selectedMonth && r.year === selectedYear
    );
    return { currentRun: match || null, allRuns: runs };
  }, [refreshTick, selectedMonth, selectedYear]);

  const filteredRecords = useMemo(() => {
    if (!currentRun) return [];
    const q = search.trim().toLowerCase();
    return currentRun.records.filter((r) => {
      if (deptFilter !== "ALL" && r.department !== deptFilter) return false;
      if (!q) return true;
      return (
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeId.toLowerCase().includes(q)
      );
    });
  }, [currentRun, deptFilter, search]);

  const totals = useMemo(() => {
    const list = currentRun?.records || [];
    return {
      count: list.length,
      gross: list.reduce((s, r) => s + r.grossEarned, 0),
      otAndBonus: list.reduce((s, r) => s + r.overtimeAmount + r.bonus, 0),
      deductions: list.reduce(
        (s, r) => s + r.deductions + r.advanceSalary + r.absentDeduction,
        0
      ),
      net: list.reduce((s, r) => s + r.netSalary, 0),
    };
  }, [currentRun]);

  const handleGeneratePayroll = () => {
    payrollService.generateForMonth(selectedMonth, selectedYear);
    showToast(
      formatText(t.payroll.toast.generated, {
        month: getMonthName(selectedMonth, language),
        year: selectedYear,
      }),
      "info"
    );
    setRefreshTick((v) => v + 1);
  };

  const handleOpenAdjustment = (rec: PayrollRecord) => {
    setEditingRecord(rec);
    setBonusInput(String(rec.bonus));
    setAdvanceInput(String(rec.advanceSalary));
    setDeductionsInput(String(rec.deductions));
  };

  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    payrollService.updateRecordAdjustment(
      selectedMonth,
      selectedYear,
      editingRecord.employeeId,
      {
        bonus: Number(bonusInput) || 0,
        advanceSalary: Number(advanceInput) || 0,
        deductions: Number(deductionsInput) || 0,
      }
    );
    showToast(t.payroll.toast.adjusted, "success");
    setEditingRecord(null);
    setRefreshTick((v) => v + 1);
  };

  const handleConfirmApprove = () => {
    payrollService.approveRun(
      selectedMonth,
      selectedYear,
      settings.app.adminName
    );
    showToast(t.payroll.toast.approved, "success");
    setApproveConfirmOpen(false);
    setRefreshTick((v) => v + 1);
  };

  const handleViewHistoricalRun = (run: PayrollRun) => {
    setSelectedMonth(run.month);
    setSelectedYear(run.year);
    setActiveTab("current");
  };

  const approvedRuns = allRuns.filter((r) => r.status === "Approved");
  const monthOptions = getMonthOptions(language);
  const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.payroll.title}
        subtitle={t.payroll.subtitle}
        actions={
          <div className="flex flex-wrap gap-3">
            {(!currentRun || currentRun.status === "Draft") && (
              <Button size="lg" onClick={handleGeneratePayroll}>
                <Calculator className="h-5 w-5" />
                {t.payroll.generatePayroll}
              </Button>
            )}
            {currentRun && currentRun.status === "Draft" && (
              <Button
                size="lg"
                variant="success"
                onClick={() => setApproveConfirmOpen(true)}
              >
                <CheckCircle2 className="h-5 w-5" />
                {t.payroll.approvePayroll}
              </Button>
            )}
          </div>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "current" | "history")}
      >
        <TabsList className="no-print">
          <TabsTrigger value="current">
            <IndianRupee className="h-4 w-4" />
            {t.payroll.currentPayrollTab}
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="h-4 w-4" />
            {t.payroll.historyTab}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="current" className="space-y-5">
          {/* Manual Approval Safety Banner */}
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 no-print">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-sm font-medium">{t.payroll.manualApprovalRule}</p>
          </div>

          {/* Month/Year & Filter Bar */}
          <Card className="no-print">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-center">
                <div className="md:col-span-3">
                  <Select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    aria-label={t.payroll.selectMonth}
                  >
                    {monthOptions.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="md:col-span-2">
                  <Select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    aria-label={t.payroll.selectYear}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="relative md:col-span-4">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.app.searchPlaceholder}
                    className="pl-10"
                  />
                </div>

                <div className="md:col-span-3">
                  <Select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                  >
                    <option value="ALL">{t.employees.allDepartments}</option>
                    {settings.employee.departments.map((d) => (
                      <option key={d} value={d}>
                        {translateDept(d)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {!currentRun ? (
            <EmptyState
              icon={FileSpreadsheet}
              title={`${getMonthName(selectedMonth, language)} ${selectedYear} — ${t.app.noData}`}
              description={t.payroll.manualApprovalRule}
              actionLabel={t.payroll.generatePayroll}
              onAction={handleGeneratePayroll}
            />
          ) : (
            <>
              {/* Status & Summary Cards */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold">
                    {getMonthName(currentRun.month, language)} {currentRun.year}
                  </h2>
                  <Badge
                    variant={
                      currentRun.status === "Approved" ? "success" : "warning"
                    }
                  >
                    {currentRun.status === "Approved"
                      ? t.payroll.approvedBadge
                      : t.payroll.draftBadge}
                  </Badge>
                </div>
                {currentRun.approvedAt && (
                  <p className="text-sm text-muted-foreground">
                    {t.payroll.history.approvedAt}:{" "}
                    {formatDateTimeDDMMYYYY(currentRun.approvedAt)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t.payroll.summary.staffCount}
                    </p>
                    <p className="mt-1 text-2xl font-bold">{totals.count}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t.payroll.summary.grossTotal}
                    </p>
                    <p className="mt-1 text-2xl font-bold">
                      {formatCurrencyINR(totals.gross)}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t.payroll.summary.overtimeBonus}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                      +{formatCurrencyINR(totals.otAndBonus)}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t.payroll.summary.totalDeductions}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">
                      -{formatCurrencyINR(totals.deductions)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-primary/40 bg-primary/5">
                  <CardContent className="p-4">
                    <p className="text-xs font-semibold text-primary">
                      {t.payroll.summary.netPayable}
                    </p>
                    <p className="mt-1 text-2xl font-extrabold text-primary">
                      {formatCurrencyINR(totals.net)}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Payroll Table */}
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.payroll.table.employeeId}</TableHead>
                      <TableHead>{t.payroll.table.employeeName}</TableHead>
                      <TableHead>{t.payroll.table.monthlySalary}</TableHead>
                      <TableHead>{t.payroll.table.workingDays}</TableHead>
                      <TableHead>{t.payroll.table.presentDays}</TableHead>
                      <TableHead>{t.payroll.table.paidLeave}</TableHead>
                      <TableHead>{t.payroll.table.unpaidLeave}</TableHead>
                      <TableHead>{t.payroll.table.overtime}</TableHead>
                      <TableHead>{t.payroll.table.deductions}</TableHead>
                      <TableHead>{t.payroll.table.netSalary}</TableHead>
                      <TableHead className="text-right no-print">
                        {t.payroll.table.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRecords.map((rec) => {
                      const totalDed =
                        rec.deductions + rec.advanceSalary + rec.absentDeduction;
                      return (
                        <TableRow key={rec.id}>
                          <TableCell className="font-bold text-primary">
                            {rec.employeeId}
                          </TableCell>
                          <TableCell>
                            <p className="font-semibold">{rec.employeeName}</p>
                            <p className="text-xs text-muted-foreground">
                              {translateDept(rec.department)}
                            </p>
                          </TableCell>
                          <TableCell>
                            {formatCurrencyINR(rec.monthlySalary)}
                          </TableCell>
                          <TableCell>{rec.workingDays}</TableCell>
                          <TableCell>
                            {rec.presentDays}
                            {rec.halfDays > 0 ? ` (+${rec.halfDays}H)` : ""}
                          </TableCell>
                          <TableCell>{rec.paidLeaveDays}</TableCell>
                          <TableCell>
                            {rec.unpaidLeaveDays + rec.absentDays}
                          </TableCell>
                          <TableCell className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {formatCurrencyINR(rec.overtimeAmount)}
                          </TableCell>
                          <TableCell className="text-red-600 dark:text-red-400 font-medium">
                            {formatCurrencyINR(totalDed)}
                          </TableCell>
                          <TableCell className="font-extrabold text-primary whitespace-nowrap">
                            {formatCurrencyINR(rec.netSalary)}
                          </TableCell>
                          <TableCell className="no-print">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPreviewRecord(rec)}
                              >
                                <Eye className="h-4 w-4" />
                                {t.payroll.actions.previewSalary}
                              </Button>
                              {currentRun.status === "Draft" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleOpenAdjustment(rec)}
                                  title={t.payroll.actions.editAdjustment}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => setPayslipRecord(rec)}
                              >
                                <Printer className="h-4 w-4" />
                                {t.payroll.actions.downloadPayslip}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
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
                <EmptyState title={t.payroll.history.noHistory} />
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
                    {approvedRuns.map((run) => (
                      <TableRow key={run.id}>
                        <TableCell className="font-bold">
                          {getMonthName(run.month, language)} {run.year}
                        </TableCell>
                        <TableCell>{run.totalEmployees}</TableCell>
                        <TableCell className="font-bold text-primary">
                          {formatCurrencyINR(run.totalNetSalary)}
                        </TableCell>
                        <TableCell>
                          {formatDateTimeDDMMYYYY(run.approvedAt)}
                        </TableCell>
                        <TableCell>{run.approvedBy || t.app.admin}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleViewHistoricalRun(run)}
                          >
                            <Eye className="h-4 w-4" />
                            {t.payroll.history.viewRun}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Preview Salary Calculation Modal */}
      <Dialog
        open={Boolean(previewRecord)}
        onOpenChange={(open) => {
          if (!open) setPreviewRecord(null);
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t.payroll.previewModal.title}</DialogTitle>
            <DialogDescription>
              {previewRecord?.employeeName} ({previewRecord?.employeeId}) •{" "}
              {previewRecord
                ? `${getMonthName(previewRecord.month, language)} ${previewRecord.year}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {previewRecord && (
            <div className="space-y-4">
              <div className="rounded-xl border bg-muted/30 p-4 text-sm space-y-1.5">
                <p className="font-bold text-foreground">
                  {t.payroll.previewModal.attendanceBreakdown}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <span>
                    {t.payroll.table.workingDays}:{" "}
                    <strong>{previewRecord.workingDays}</strong>
                  </span>
                  <span>
                    {t.payroll.table.presentDays}:{" "}
                    <strong>{previewRecord.presentDays}</strong>
                  </span>
                  <span>
                    {t.payroll.table.paidLeave}:{" "}
                    <strong>{previewRecord.paidLeaveDays}</strong>
                  </span>
                  <span>
                    {t.payroll.table.unpaidLeave}:{" "}
                    <strong>
                      {previewRecord.unpaidLeaveDays + previewRecord.absentDays}
                    </strong>
                  </span>
                  <span>
                    {t.payroll.table.overtime}:{" "}
                    <strong>
                      {previewRecord.overtimeHours} {t.app.hrs}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border p-4 space-y-2">
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">
                    {t.payroll.previewModal.earnings}
                  </p>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.basicSalary}</span>
                    <span>{formatCurrencyINR(previewRecord.basicSalary)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.balanceSalary}</span>
                    <span>
                      {formatCurrencyINR(
                        previewRecord.monthlySalary - previewRecord.basicSalary
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.overtimePay}</span>
                    <span>
                      +{formatCurrencyINR(previewRecord.overtimeAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.bonus}</span>
                    <span>+{formatCurrencyINR(previewRecord.bonus)}</span>
                  </div>
                </div>

                <div className="rounded-xl border p-4 space-y-2">
                  <p className="font-bold text-red-700 dark:text-red-400">
                    {t.payroll.previewModal.deductions}
                  </p>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.absentDeduction}</span>
                    <span>
                      -{formatCurrencyINR(previewRecord.absentDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.pfEsiDeductions}</span>
                    <span>-{formatCurrencyINR(previewRecord.deductions)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t.payroll.previewModal.advanceSalary}</span>
                    <span>
                      -{formatCurrencyINR(previewRecord.advanceSalary)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-primary/10 p-4">
                <span className="text-base font-bold text-foreground">
                  {t.payroll.previewModal.netPayable}
                </span>
                <span className="text-2xl font-extrabold text-primary">
                  {formatCurrencyINR(previewRecord.netSalary)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {t.payroll.previewModal.formulaNote}
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewRecord(null)}>
              {t.app.close}
            </Button>
            {previewRecord && (
              <Button
                onClick={() => {
                  const rec = previewRecord;
                  setPreviewRecord(null);
                  setPayslipRecord(rec);
                }}
              >
                <Printer className="h-4 w-4" />
                {t.payroll.actions.downloadPayslip}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Bonus / Advance / Deductions Modal */}
      <Dialog
        open={Boolean(editingRecord)}
        onOpenChange={(open) => {
          if (!open) setEditingRecord(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t.payroll.editModal.title}</DialogTitle>
            <DialogDescription>
              {editingRecord?.employeeName} ({editingRecord?.employeeId})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAdjustment} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="adj-bonus">{t.payroll.editModal.bonus}</Label>
              <Input
                id="adj-bonus"
                type="number"
                min={0}
                value={bonusInput}
                onChange={(e) => setBonusInput(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-adv">
                {t.payroll.editModal.advanceSalary}
              </Label>
              <Input
                id="adj-adv"
                type="number"
                min={0}
                value={advanceInput}
                onChange={(e) => setAdvanceInput(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-ded">{t.payroll.editModal.deductions}</Label>
              <Input
                id="adj-ded"
                type="number"
                min={0}
                value={deductionsInput}
                onChange={(e) => setDeductionsInput(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingRecord(null)}
              >
                {t.app.cancel}
              </Button>
              <Button type="submit">{t.app.save}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Printable Payslip Modal */}
      <Dialog
        open={Boolean(payslipRecord)}
        onOpenChange={(open) => {
          if (!open) setPayslipRecord(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {payslipRecord && (
            <div className="space-y-5">
              <div className="border-b pb-4 text-center">
                <h2 className="text-2xl font-extrabold text-primary">
                  {language === "ta"
                    ? settings.company.nameTa
                    : settings.company.name}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {settings.company.address}
                </p>
                <p className="mt-2 inline-block rounded-lg bg-primary/10 px-4 py-1 text-base font-bold text-primary">
                  {t.payroll.payslip.title}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border p-4 text-sm">
                <div>
                  <p className="text-muted-foreground">
                    {t.payroll.table.employeeName}
                  </p>
                  <p className="font-bold text-base">
                    {payslipRecord.employeeName} ({payslipRecord.employeeId})
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    {t.payroll.payslip.payPeriod}
                  </p>
                  <p className="font-bold text-base">
                    {getMonthName(payslipRecord.month, language)}{" "}
                    {payslipRecord.year}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    {t.employees.table.department}
                  </p>
                  <p className="font-semibold">
                    {translateDept(payslipRecord.department)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    {t.employees.table.designation}
                  </p>
                  <p className="font-semibold">
                    {translateDesignation(payslipRecord.designation)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    {t.payroll.table.presentDays} / {t.payroll.table.workingDays}
                  </p>
                  <p className="font-semibold">
                    {payslipRecord.presentDays} / {payslipRecord.workingDays}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    {t.payroll.payslip.generatedOn}
                  </p>
                  <p className="font-semibold">
                    {formatDateDDMMYYYY(getTodayISO())}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border p-4 space-y-2 text-sm">
                  <h4 className="font-bold border-b pb-1.5">
                    {t.payroll.previewModal.earnings}
                  </h4>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.basicSalary}</span>
                    <span>{formatCurrencyINR(payslipRecord.basicSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.balanceSalary}</span>
                    <span>
                      {formatCurrencyINR(
                        payslipRecord.monthlySalary - payslipRecord.basicSalary
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.overtimePay}</span>
                    <span>
                      {formatCurrencyINR(payslipRecord.overtimeAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.bonus}</span>
                    <span>{formatCurrencyINR(payslipRecord.bonus)}</span>
                  </div>
                </div>

                <div className="rounded-xl border p-4 space-y-2 text-sm">
                  <h4 className="font-bold border-b pb-1.5">
                    {t.payroll.previewModal.deductions}
                  </h4>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.absentDeduction}</span>
                    <span>
                      {formatCurrencyINR(payslipRecord.absentDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.pfEsiDeductions}</span>
                    <span>{formatCurrencyINR(payslipRecord.deductions)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t.payroll.previewModal.advanceSalary}</span>
                    <span>
                      {formatCurrencyINR(payslipRecord.advanceSalary)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border-2 border-primary/40 bg-primary/5 p-4">
                <span className="text-lg font-bold">
                  {t.payroll.previewModal.netPayable}
                </span>
                <span className="text-2xl font-extrabold text-primary">
                  {formatCurrencyINR(payslipRecord.netSalary)}
                </span>
              </div>

              <div className="flex justify-between pt-6 text-sm text-muted-foreground">
                <span className="border-t pt-2">
                  {t.payroll.payslip.employeeSign}
                </span>
                <span className="border-t pt-2">
                  {t.payroll.payslip.authorizedSign}
                </span>
              </div>

              <DialogFooter className="no-print">
                <Button
                  variant="outline"
                  onClick={() => setPayslipRecord(null)}
                >
                  {t.app.close}
                </Button>
                <Button onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  {t.payroll.payslip.printPayslip}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Payroll Approval Confirmation */}
      <ConfirmDialog
        open={approveConfirmOpen}
        onOpenChange={setApproveConfirmOpen}
        title={t.payroll.approveDialog.title}
        description={formatText(t.payroll.approveDialog.message, {
          month: getMonthName(selectedMonth, language),
          year: selectedYear,
          count: totals.count,
          total: formatCurrencyINR(totals.net),
        })}
        confirmLabel={t.payroll.approveDialog.confirmButton}
        variant="success"
        onConfirm={handleConfirmApprove}
      />
    </div>
  );
};

