import React, { useMemo, useState } from "react";
import {
  CalendarCheck,
  CalendarClock,
  CalendarOff,
  Check,
  History,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { LeaveStatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { employeeService } from "@/services/employeeService";
import { leaveService } from "@/services/leaveService";
import type { LeaveRequest, LeaveType } from "@/types";
import { formatDateDDMMYYYY, getTodayISO } from "@/utils/dateFormatter";

const LEAVE_TYPES: LeaveType[] = [
  "Casual Leave",
  "Sick Leave",
  "Earned Leave",
  "Emergency Leave",
  "Unpaid Leave",
];

export const LeaveManagementPage: React.FC = () => {
  const { t, translateDept, formatText } = useLanguage();
  const { showToast } = useToast();

  const [refreshTick, setRefreshTick] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Apply leave modal state
  const [applyOpen, setApplyOpen] = useState(false);
  const [formEmployeeId, setFormEmployeeId] = useState("");
  const [formLeaveType, setFormLeaveType] = useState<LeaveType>("Casual Leave");
  const [formFromDate, setFormFromDate] = useState(getTodayISO());
  const [formToDate, setFormToDate] = useState(getTodayISO());
  const [formReason, setFormReason] = useState("");

  // Confirm Approve / Reject
  const [reviewAction, setReviewAction] = useState<{
    request: LeaveRequest;
    decision: "Approved" | "Rejected";
  } | null>(null);

  const employees = useMemo(() => {
    void refreshTick;
    return employeeService.getAll().filter((e) => e.status === "Active");
  }, [refreshTick]);

  const allLeaves = useMemo(() => {
    void refreshTick;
    return leaveService.getAll();
  }, [refreshTick]);

  const counts = useMemo(() => {
    return {
      total: allLeaves.length,
      pending: allLeaves.filter((l) => l.status === "Pending").length,
      approved: allLeaves.filter((l) => l.status === "Approved").length,
      rejected: allLeaves.filter((l) => l.status === "Rejected").length,
    };
  }, [allLeaves]);

  const pendingLeaves = useMemo(
    () => allLeaves.filter((l) => l.status === "Pending"),
    [allLeaves]
  );

  const historyLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allLeaves.filter((l) => {
      if (statusFilter !== "ALL" && l.status !== statusFilter) return false;
      if (q) {
        return (
          l.employeeName.toLowerCase().includes(q) ||
          l.employeeId.toLowerCase().includes(q) ||
          l.reason.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allLeaves, statusFilter, search]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [employees, search]);

  const handleOpenApply = () => {
    setFormEmployeeId(employees[0]?.id || "");
    setFormLeaveType("Casual Leave");
    setFormFromDate(getTodayISO());
    setFormToDate(getTodayISO());
    setFormReason("");
    setApplyOpen(true);
  };

  const handleCreateLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmployeeId || !formReason.trim()) return;
    leaveService.create({
      employeeId: formEmployeeId,
      leaveType: formLeaveType,
      fromDate: formFromDate,
      toDate: formToDate < formFromDate ? formFromDate : formToDate,
      reason: formReason,
    });
    setApplyOpen(false);
    setRefreshTick((v) => v + 1);
    showToast(t.leave.toast.created, "success");
  };

  const handleConfirmReview = () => {
    if (!reviewAction) return;
    leaveService.review(reviewAction.request.id, reviewAction.decision);
    showToast(
      reviewAction.decision === "Approved"
        ? t.leave.toast.approved
        : t.leave.toast.rejected,
      reviewAction.decision === "Approved" ? "success" : "info"
    );
    setReviewAction(null);
    setRefreshTick((v) => v + 1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.leave.title}
        subtitle={t.leave.subtitle}
        actions={
          <Button onClick={handleOpenApply}>
            <Plus className="h-4 w-4" />
            {t.leave.applyLeave}
          </Button>
        }
      />

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass-card-interactive">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                {t.leave.statuses.Pending}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                {counts.pending}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <CalendarClock className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card-interactive">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                {t.leave.statuses.Approved}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {counts.approved}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CalendarCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card-interactive">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                {t.leave.statuses.Rejected}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-rose-600 dark:text-rose-400">
                {counts.rejected}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <CalendarOff className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card-interactive">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                {t.leave.allStatuses}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-primary">
                {counts.total}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Users className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="requests">
        <TabsList>
          <TabsTrigger value="requests">
            <CalendarClock className="h-4 w-4" />
            {t.leave.requestsTab}
            {counts.pending > 0 && (
              <span className="ml-1 rounded-full bg-white/25 px-2 py-0.5 text-xs font-bold">
                {counts.pending}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="h-4 w-4" />
            {t.leave.historyTab}
          </TabsTrigger>
          <TabsTrigger value="balances">
            <Users className="h-4 w-4" />
            {t.leave.balancesTab}
          </TabsTrigger>
        </TabsList>

        {/* Pending Requests Cards */}
        <TabsContent value="requests">
          {pendingLeaves.length === 0 ? (
            <Card>
              <CardContent className="py-10">
                <EmptyState
                  icon={CalendarCheck}
                  title={t.leave.requestsTab}
                  description={t.dashboard.noPendingLeaves}
                />
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {pendingLeaves.map((req) => (
                <Card key={req.id} className="glass-card-interactive">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-bold text-foreground">
                          {req.employeeName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {req.employeeId} • {translateDept(req.department)}
                        </p>
                      </div>
                      <LeaveStatusBadge status={req.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.leaveType}
                        </p>
                        <p className="font-semibold">
                          {t.leave.leaveTypes[req.leaveType]}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.duration}
                        </p>
                        <p className="font-semibold">
                          {req.days} {t.app.days}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.fromDate}
                        </p>
                        <p className="font-medium">
                          {formatDateDDMMYYYY(req.fromDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.toDate}
                        </p>
                        <p className="font-medium">
                          {formatDateDDMMYYYY(req.toDate)}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t.leave.card.reason}
                      </p>
                      <p className="mt-0.5 text-sm text-foreground">
                        {req.reason}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-rose-600 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/10"
                        onClick={() =>
                          setReviewAction({ request: req, decision: "Rejected" })
                        }
                      >
                        <X className="h-4 w-4" />
                        {t.leave.reject}
                      </Button>
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() =>
                          setReviewAction({ request: req, decision: "Approved" })
                        }
                      >
                        <Check className="h-4 w-4" />
                        {t.leave.approve}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Leave History Table */}
        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.app.searchPlaceholder}
                  className="pl-9"
                />
              </div>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-48"
              >
                <option value="ALL">{t.leave.allStatuses}</option>
                <option value="Pending">{t.leave.statuses.Pending}</option>
                <option value="Approved">{t.leave.statuses.Approved}</option>
                <option value="Rejected">{t.leave.statuses.Rejected}</option>
              </Select>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0 sm:p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.leave.card.employeeId}</TableHead>
                    <TableHead>{t.leave.balances.employee}</TableHead>
                    <TableHead>{t.leave.card.leaveType}</TableHead>
                    <TableHead>{t.leave.card.fromDate}</TableHead>
                    <TableHead>{t.leave.card.duration}</TableHead>
                    <TableHead>{t.leave.card.reason}</TableHead>
                    <TableHead>{t.leave.card.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyLeaves.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell className="font-mono text-sm font-semibold text-primary">
                        {req.employeeId}
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold">{req.employeeName}</p>
                        <p className="text-xs text-muted-foreground">
                          {translateDept(req.department)}
                        </p>
                      </TableCell>
                      <TableCell>{t.leave.leaveTypes[req.leaveType]}</TableCell>
                      <TableCell>
                        {formatDateDDMMYYYY(req.fromDate)} —{" "}
                        {formatDateDDMMYYYY(req.toDate)}
                      </TableCell>
                      <TableCell>
                        {req.days} {t.app.days}
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {req.reason}
                      </TableCell>
                      <TableCell>
                        <LeaveStatusBadge status={req.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Employee Leave Balances */}
        <TabsContent value="balances" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.app.searchPlaceholder}
                  className="pl-9"
                />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-0 sm:p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.leave.card.employeeId}</TableHead>
                    <TableHead>{t.leave.balances.employee}</TableHead>
                    <TableHead>{t.leave.balances.department}</TableHead>
                    <TableHead>{t.leave.balances.casual}</TableHead>
                    <TableHead>{t.leave.balances.sick}</TableHead>
                    <TableHead>{t.leave.balances.earned}</TableHead>
                    <TableHead>{t.leave.balances.totalRemaining}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBalances.slice(0, 30).map((emp) => {
                    const total =
                      emp.leaveBalance.casual +
                      emp.leaveBalance.sick +
                      emp.leaveBalance.earned;
                    return (
                      <TableRow key={emp.id}>
                        <TableCell className="font-mono text-sm font-semibold text-primary">
                          {emp.id}
                        </TableCell>
                        <TableCell className="font-semibold">
                          {emp.fullName}
                        </TableCell>
                        <TableCell>{translateDept(emp.department)}</TableCell>
                        <TableCell>{emp.leaveBalance.casual}</TableCell>
                        <TableCell>{emp.leaveBalance.sick}</TableCell>
                        <TableCell>{emp.leaveBalance.earned}</TableCell>
                        <TableCell className="font-bold text-primary">
                          {total} {t.app.days}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Apply Leave Modal */}
      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t.leave.applyLeave}</DialogTitle>
            <DialogDescription>{t.leave.form.instruction}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateLeave} className="space-y-4">
            <div>
              <Label>{t.leave.form.employee}</Label>
              <Select
                value={formEmployeeId}
                onChange={(e) => setFormEmployeeId(e.target.value)}
                className="mt-1.5"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.id} — {emp.fullName} ({translateDept(emp.department)})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label>{t.leave.form.leaveType}</Label>
              <Select
                value={formLeaveType}
                onChange={(e) => setFormLeaveType(e.target.value as LeaveType)}
                className="mt-1.5"
              >
                {LEAVE_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {t.leave.leaveTypes[lt]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t.leave.form.fromDate}</Label>
                <Input
                  type="date"
                  value={formFromDate}
                  onChange={(e) => setFormFromDate(e.target.value)}
                  className="mt-1.5"
                  required
                />
              </div>
              <div>
                <Label>{t.leave.form.toDate}</Label>
                <Input
                  type="date"
                  value={formToDate}
                  min={formFromDate}
                  onChange={(e) => setFormToDate(e.target.value)}
                  className="mt-1.5"
                  required
                />
              </div>
            </div>

            <div>
              <Label>{t.leave.form.reason}</Label>
              <Textarea
                value={formReason}
                onChange={(e) => setFormReason(e.target.value)}
                placeholder={t.leave.form.reasonPlaceholder}
                className="mt-1.5"
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setApplyOpen(false)}
              >
                {t.app.cancel}
              </Button>
              <Button type="submit">{t.app.save}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve / Reject Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(reviewAction)}
        onOpenChange={(open) => !open && setReviewAction(null)}
        title={
          reviewAction?.decision === "Approved"
            ? t.leave.confirmApprove.title
            : t.leave.confirmReject.title
        }
        description={
          reviewAction
            ? formatText(
                reviewAction.decision === "Approved"
                  ? t.leave.confirmApprove.message
                  : t.leave.confirmReject.message,
                {
                  days: reviewAction.request.days,
                  type: t.leave.leaveTypes[reviewAction.request.leaveType],
                  name: reviewAction.request.employeeName,
                  from: formatDateDDMMYYYY(reviewAction.request.fromDate),
                  to: formatDateDDMMYYYY(reviewAction.request.toDate),
                }
              )
            : ""
        }
        confirmLabel={
          reviewAction?.decision === "Approved"
            ? t.leave.approve
            : t.leave.reject
        }
        variant={
          reviewAction?.decision === "Approved" ? "default" : "destructive"
        }
        onConfirm={handleConfirmReview}
      />
    </div>
  );
};
