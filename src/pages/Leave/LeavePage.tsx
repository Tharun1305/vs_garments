import React, { useMemo, useState } from "react";
import {
  CalendarOff,
  Check,
  History,
  Languages,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { LeaveStatusBadge } from "@/components/common/StatusBadge";
import { LeaveRequestModal } from "@/components/forms/LeaveRequestModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { useTranslation } from "@/hooks/useTranslation";
import { employeeService } from "@/services/employeeService";
import { leaveService } from "@/services/leaveService";
import type { LeaveRequest } from "@/types";
import { formatDateDDMMYYYY } from "@/utils/dateFormatter";

export const LeavePage: React.FC = () => {
  const { language, t, translateDept, formatText } = useLanguage();
  const { showToast } = useToast();
  const { translateText } = useTranslation();

  const [refreshTick, setRefreshTick] = useState(0);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [applyOpen, setApplyOpen] = useState(false);
  const [translatedReasons, setTranslatedReasons] = useState<
    Record<string, { text: string; provider: string }>
  >({});
  const [translatingLeaveId, setTranslatingLeaveId] = useState<string | null>(
    null
  );

  const handleTranslateReason = async (lv: LeaveRequest) => {
    setTranslatingLeaveId(lv.id);
    try {
      const res = await translateText({
        text: lv.reason,
        targetLang: language,
        context: "leave_management",
        simpleTamil: true,
      });
      setTranslatedReasons((prev) => ({
        ...prev,
        [lv.id]: { text: res.translatedText, provider: res.providerUsed },
      }));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.ai.errorFriendly,
        "warning"
      );
    } finally {
      setTranslatingLeaveId(null);
    }
  };

  const [pendingAction, setPendingAction] = useState<{
    type: "Approved" | "Rejected";
    request: LeaveRequest;
  } | null>(null);

  const { leaves, employees } = useMemo(() => {
    void refreshTick;
    return {
      leaves: leaveService.getAll(),
      employees: employeeService.getAll(),
    };
  }, [refreshTick]);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "Active"),
    [employees]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaves.filter((lv) => {
      if (statusFilter !== "ALL" && lv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        lv.employeeName.toLowerCase().includes(q) ||
        lv.employeeId.toLowerCase().includes(q) ||
        lv.reason.toLowerCase().includes(q)
      );
    });
  }, [leaves, statusFilter, search]);

  const historyRequests = useMemo(
    () => leaves.filter((lv) => lv.status !== "Pending"),
    [leaves]
  );

  const handleConfirmAction = () => {
    if (!pendingAction) return;
    leaveService.updateStatus(pendingAction.request.id, pendingAction.type);
    showToast(
      pendingAction.type === "Approved"
        ? t.leave.toast.approved
        : t.leave.toast.rejected,
      pendingAction.type === "Approved" ? "success" : "info"
    );
    setPendingAction(null);
    setRefreshTick((v) => v + 1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.leave.title}
        subtitle={t.leave.subtitle}
        actions={
          <Button size="lg" onClick={() => setApplyOpen(true)}>
            <Plus className="h-5 w-5" />
            {t.leave.applyLeave}
          </Button>
        }
      />

      <Tabs defaultValue="requests">
        <TabsList>
          <TabsTrigger value="requests">
            <CalendarOff className="h-4 w-4" />
            {t.leave.requestsTab}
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

        <TabsContent value="requests" className="space-y-5">
          {/* Search + Status Filter */}
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="relative md:col-span-8">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.app.searchPlaceholder}
                    className="pl-10"
                  />
                </div>
                <div className="md:col-span-4">
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label={t.leave.filterStatus}
                  >
                    <option value="ALL">{t.leave.allStatuses}</option>
                    <option value="Pending">{t.leave.statuses.Pending}</option>
                    <option value="Approved">
                      {t.leave.statuses.Approved}
                    </option>
                    <option value="Rejected">
                      {t.leave.statuses.Rejected}
                    </option>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Leave Request Cards */}
          {filteredRequests.length === 0 ? (
            <EmptyState
              icon={CalendarOff}
              title={t.app.noData}
              actionLabel={t.leave.applyLeave}
              onAction={() => setApplyOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredRequests.map((lv) => (
                <Card key={lv.id}>
                  <CardContent className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <EmployeeAvatar name={lv.employeeName} size="md" />
                        <div>
                          <h3 className="text-lg font-bold text-foreground">
                            {lv.employeeName}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {lv.employeeId} • {translateDept(lv.department)}
                          </p>
                        </div>
                      </div>
                      <LeaveStatusBadge status={lv.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3.5 text-sm sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.leaveType}
                        </p>
                        <p className="font-semibold">
                          {t.leave.leaveTypes[lv.leaveType]}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.fromDate}
                        </p>
                        <p className="font-semibold">
                          {formatDateDDMMYYYY(lv.fromDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.toDate}
                        </p>
                        <p className="font-semibold">
                          {formatDateDDMMYYYY(lv.toDate)} ({lv.days}{" "}
                          {t.app.days})
                        </p>
                      </div>
                    </div>

                    <div className="text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted-foreground">
                          {t.leave.card.reason}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleTranslateReason(lv)}
                          disabled={translatingLeaveId === lv.id}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                        >
                          <Languages className="h-3.5 w-3.5" />
                          {translatingLeaveId === lv.id
                            ? t.ai.translating
                            : t.ai.translateReason}
                        </button>
                      </div>
                      <p className="mt-0.5 text-base font-medium text-foreground">
                        {lv.reason}
                      </p>
                      {translatedReasons[lv.id] && (
                        <div className="mt-2 rounded-xl bg-primary/5 border border-primary/20 px-3 py-2 text-sm">
                          <span className="text-xs font-bold text-primary">
                            {t.ai.translatedLabel} ({translatedReasons[lv.id].provider}):
                          </span>{" "}
                          <span className="font-medium">
                            {translatedReasons[lv.id].text}
                          </span>
                        </div>
                      )}
                    </div>

                    {lv.status === "Pending" ? (
                      <div className="flex flex-wrap gap-3 pt-1">
                        <Button
                          variant="success"
                          className="flex-1"
                          onClick={() =>
                            setPendingAction({ type: "Approved", request: lv })
                          }
                        >
                          <Check className="h-5 w-5" />
                          {t.leave.approve}
                        </Button>
                        <Button
                          variant="destructive"
                          className="flex-1"
                          onClick={() =>
                            setPendingAction({ type: "Rejected", request: lv })
                          }
                        >
                          <X className="h-5 w-5" />
                          {t.leave.reject}
                        </Button>
                      </div>
                    ) : (
                      lv.reviewedAt && (
                        <p className="text-xs text-muted-foreground">
                          {t.leave.card.appliedOn}:{" "}
                          {formatDateDDMMYYYY(lv.appliedAt)}
                          {lv.reviewNote ? ` • ${lv.reviewNote}` : ""}
                        </p>
                      )
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card className="overflow-hidden">
            {historyRequests.length === 0 ? (
              <CardContent className="p-6">
                <EmptyState title={t.app.noData} />
              </CardContent>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.leave.card.employeeId}</TableHead>
                    <TableHead>{t.employees.table.name}</TableHead>
                    <TableHead>{t.leave.card.leaveType}</TableHead>
                    <TableHead>{t.leave.card.fromDate}</TableHead>
                    <TableHead>{t.leave.card.toDate}</TableHead>
                    <TableHead>{t.leave.card.duration}</TableHead>
                    <TableHead>{t.leave.card.reason}</TableHead>
                    <TableHead>{t.leave.card.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyRequests.map((lv) => (
                    <TableRow key={lv.id}>
                      <TableCell className="font-bold text-primary">
                        {lv.employeeId}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {lv.employeeName}
                      </TableCell>
                      <TableCell>{t.leave.leaveTypes[lv.leaveType]}</TableCell>
                      <TableCell>{formatDateDDMMYYYY(lv.fromDate)}</TableCell>
                      <TableCell>{formatDateDDMMYYYY(lv.toDate)}</TableCell>
                      <TableCell>
                        {lv.days} {t.app.days}
                      </TableCell>
                      <TableCell>{lv.reason}</TableCell>
                      <TableCell>
                        <LeaveStatusBadge status={lv.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="balances">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.employees.table.employeeId}</TableHead>
                  <TableHead>{t.leave.balances.employee}</TableHead>
                  <TableHead>{t.leave.balances.department}</TableHead>
                  <TableHead>{t.leave.balances.casual}</TableHead>
                  <TableHead>{t.leave.balances.sick}</TableHead>
                  <TableHead>{t.leave.balances.earned}</TableHead>
                  <TableHead>{t.leave.balances.totalRemaining}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeEmployees.map((emp) => {
                  const total =
                    emp.leaveBalance.casual +
                    emp.leaveBalance.sick +
                    emp.leaveBalance.earned;
                  return (
                    <TableRow key={emp.id}>
                      <TableCell className="font-bold text-primary">
                        {emp.id}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {emp.fullName}
                      </TableCell>
                      <TableCell>{translateDept(emp.department)}</TableCell>
                      <TableCell>{emp.leaveBalance.casual}</TableCell>
                      <TableCell>{emp.leaveBalance.sick}</TableCell>
                      <TableCell>{emp.leaveBalance.earned}</TableCell>
                      <TableCell>
                        <Badge variant="info">
                          {total} {t.app.days}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Apply Leave Modal */}
      <LeaveRequestModal
        open={applyOpen}
        onOpenChange={setApplyOpen}
        employees={employees}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />

      {/* Approve / Reject Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        title={
          pendingAction?.type === "Approved"
            ? t.leave.confirmApprove.title
            : t.leave.confirmReject.title
        }
        description={
          pendingAction
            ? formatText(
                pendingAction.type === "Approved"
                  ? t.leave.confirmApprove.message
                  : t.leave.confirmReject.message,
                {
                  name: pendingAction.request.employeeName,
                  days: pendingAction.request.days,
                  type: t.leave.leaveTypes[pendingAction.request.leaveType],
                  from: formatDateDDMMYYYY(pendingAction.request.fromDate),
                  to: formatDateDDMMYYYY(pendingAction.request.toDate),
                }
              )
            : ""
        }
        confirmLabel={
          pendingAction?.type === "Approved" ? t.leave.approve : t.leave.reject
        }
        variant={
          pendingAction?.type === "Approved" ? "success" : "destructive"
        }
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};

