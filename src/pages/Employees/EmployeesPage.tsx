import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { EmployeeStatusBadge } from "@/components/common/StatusBadge";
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
import { useLanguage } from "@/hooks/useLanguage";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useToast } from "@/hooks/useToast";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import type { Employee } from "@/types";
import { formatCurrencyINR, getTodayISO } from "@/utils/dateFormatter";
import { matchesNameSearch } from "@/utils/tamilNames";

const EmployeeFormModal = lazy(() =>
  import("@/components/forms/EmployeeFormModal").then((m) => ({
    default: m.EmployeeFormModal,
  }))
);

const PAGE_SIZE = 15;

interface EmployeeItemProps {
  emp: Employee;
  displayName: string;
  earnedWage: number;
  viewLabel: string;
  editLabel: string;
  deleteLabel: string;
  onEdit: (emp: Employee) => void;
  onDelete: (emp: Employee) => void;
}

const EmployeeDesktopRow = React.memo<EmployeeItemProps>(
  ({
    emp,
    displayName,
    earnedWage,
    viewLabel,
    editLabel,
    deleteLabel,
    onEdit,
    onDelete,
  }) => (
    <TableRow>
      <TableCell>
        <EmployeeAvatar name={emp.fullName} photo={emp.photo} size="sm" />
      </TableCell>
      <TableCell className="font-semibold text-primary whitespace-nowrap">
        <div className="flex flex-col">
          <span>{emp.biometricPin ? `PIN #${emp.biometricPin}` : emp.id}</span>
          {emp.mappingStatus === "Mapped" && (
            <span className="text-[11px] font-medium text-muted-foreground">
              {emp.id}
            </span>
          )}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          {emp.mappingStatus === "Unmapped" ? (
            <span className="font-semibold text-foreground">{displayName}</span>
          ) : (
            <Link
              to={`/employees/${emp.id}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {displayName}
            </Link>
          )}
          {emp.mappingStatus === "Unmapped" ? (
            <Badge variant="warning" className="text-[10px]">
              Unmapped
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px]">
              eSSL
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">{emp.phone}</TableCell>
      <TableCell className="whitespace-nowrap">
        {emp.attendanceOnly ? (
          <Badge variant="outline" className="text-[10px] text-muted-foreground">
            Attendance Only — Wage Not Applicable
          </Badge>
        ) : (
          <>
            <div className="font-semibold text-[#3478F6]">
              {formatCurrencyINR(earnedWage)}
            </div>
            {emp.mappingStatus === "Mapped" && (
              emp.fullShiftSalary != null && emp.halfShiftSalary != null ? (
                <div className="text-[11px] text-muted-foreground">
                  Full: ₹{emp.fullShiftSalary} • Half: ₹{emp.halfShiftSalary}
                </div>
              ) : emp.salaryConfigured ? (
                <div className="text-[11px] text-muted-foreground">
                  {emp.shiftAssignment === "BOTH"
                    ? `Both (₹${emp.shift1Salary ?? 0} + ₹${emp.shift2Salary ?? 0})`
                    : emp.shiftAssignment === "SHIFT_1"
                      ? `Shift 1 (₹${emp.shift1Salary ?? 0})`
                      : `Shift 2 (₹${emp.shift2Salary ?? 0})`}
                </div>
              ) : (
                <div className="text-[11px] text-muted-foreground">
                  Default (₹420 / ₹550)
                </div>
              )
            )}
          </>
        )}
      </TableCell>
      <TableCell>
        <EmployeeStatusBadge status={emp.status} />
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-1.5">
          {emp.mappingStatus === "Unmapped" ? (
            <Button variant="outline" size="sm" className="whitespace-nowrap" asChild>
              <Link to="/biometric">Link / Register</Link>
            </Button>
          ) : (
            <>
              <Button variant="outline" size="sm" className="whitespace-nowrap" asChild>
                <Link to={`/employees/${emp.id}`}>
                  <Eye className="h-4 w-4 shrink-0" />
                  {viewLabel}
                </Link>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="whitespace-nowrap"
                onClick={() => onEdit(emp)}
              >
                <Pencil className="h-4 w-4 shrink-0" />
                {editLabel}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
                onClick={() => onDelete(emp)}
                title={deleteLabel}
                aria-label={deleteLabel}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  )
);
EmployeeDesktopRow.displayName = "EmployeeDesktopRow";

const EmployeeMobileCard = React.memo<EmployeeItemProps>(
  ({
    emp,
    displayName,
    earnedWage,
    viewLabel,
    editLabel,
    deleteLabel,
    onEdit,
    onDelete,
  }) => (
    <Card className="cv-card">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-[165px] flex-1">
            <EmployeeAvatar name={emp.fullName} photo={emp.photo} size="md" />
            <div className="min-w-0 flex-1">
              {emp.mappingStatus === "Unmapped" ? (
                <span className="block break-words text-base font-bold leading-snug text-foreground">
                  {displayName}
                </span>
              ) : (
                <Link
                  to={`/employees/${emp.id}`}
                  className="block break-words text-base font-bold leading-snug text-foreground hover:text-primary"
                >
                  {displayName}
                </Link>
              )}
              <p className="break-words text-sm text-muted-foreground">
                {emp.biometricPin ? `PIN #${emp.biometricPin}` : emp.id}
                {emp.mappingStatus === "Mapped" ? ` • ${emp.id}` : " • Unmapped"}
              </p>
            </div>
          </div>
          <EmployeeStatusBadge status={emp.status} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{emp.phone || "-"}</span>
          <div className="text-right">
            <span className="font-semibold text-[#3478F6]">
              {formatCurrencyINR(earnedWage)}
            </span>
            {emp.mappingStatus === "Mapped" && !emp.salaryConfigured && (
              <div>
                <Badge variant="warning" className="text-[10px]">
                  Pending Salary Setup
                </Badge>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {emp.mappingStatus === "Unmapped" ? (
            <Button variant="outline" size="sm" className="min-h-[40px] flex-1" asChild>
              <Link to="/biometric">Link / Register</Link>
            </Button>
          ) : (
            <>
              <Button variant="outline" size="sm" className="min-h-[40px] min-w-[90px] flex-1" asChild>
                <Link to={`/employees/${emp.id}`}>
                  <Eye className="h-4 w-4 shrink-0" />
                  {viewLabel}
                </Link>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="min-h-[40px] min-w-[90px] flex-1"
                onClick={() => onEdit(emp)}
              >
                <Pencil className="h-4 w-4 shrink-0" />
                {editLabel}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="min-h-[40px] min-w-[40px] shrink-0"
                aria-label={deleteLabel}
                onClick={() => onDelete(emp)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  )
);
EmployeeMobileCard.displayName = "EmployeeMobileCard";

export const EmployeesPage: React.FC = () => {
  const { t, translateName, formatText } = useLanguage();
  const { showToast } = useToast();
  const isDesktop = useMediaQuery("(min-width: 1280px)");

  const [refreshTick, setRefreshTick] = useState(0);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [mappingFilter, setMappingFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);

  const employees = useMemo(() => {
    void refreshTick;
    return employeeService.getAll();
  }, [refreshTick]);

  const earnedMonthWages = useMemo(() => {
    void refreshTick;
    const monthPrefix = getTodayISO().slice(0, 7);
    const map = new Map<string, number>();
    for (const rec of attendanceService.getAll()) {
      if (!rec.date.startsWith(monthPrefix)) continue;
      map.set(rec.employeeId, (map.get(rec.employeeId) || 0) + (rec.dailyWage || 0));
    }
    return map;
  }, [refreshTick]);

  const filteredEmployees = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter !== "ALL" && emp.status !== statusFilter) return false;
      if (mappingFilter !== "ALL" && emp.mappingStatus !== mappingFilter) return false;
      if (!q) return true;
      return (
        matchesNameSearch(emp.fullName, q, emp.fullNameTa) ||
        emp.id.toLowerCase().includes(q) ||
        emp.phone.toLowerCase().includes(q) ||
        emp.biometricId.toLowerCase().includes(q) ||
        String(emp.biometricPin || "").includes(q) ||
        String(emp.rNo || "").includes(q)
      );
    });
  }, [employees, deferredSearch, statusFilter, mappingFilter]);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch, statusFilter, mappingFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEmployees.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);

  const visibleEmployees = useMemo(() => {
    if (showAll) return filteredEmployees;
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEmployees.slice(start, start + PAGE_SIZE);
  }, [filteredEmployees, safePage, showAll]);

  const handleOpenAdd = useCallback(() => {
    setEditingEmployee(null);
    setFormOpen(true);
  }, []);

  const handleOpenEdit = useCallback((emp: Employee) => {
    setEditingEmployee(emp);
    setFormOpen(true);
  }, []);

  const handleRequestDelete = useCallback((emp: Employee) => {
    setDeleteTarget(emp);
  }, []);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    employeeService.remove(deleteTarget.id);
    showToast(t.employees.toast.deleted, "success");
    setDeleteTarget(null);
    setRefreshTick((v) => v + 1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.employees.title}
        actions={
          <Button size="lg" onClick={handleOpenAdd} className="w-full sm:w-auto">
            <UserPlus className="h-5 w-5 shrink-0" />
            {t.employees.addEmployee}
          </Button>
        }
      />

      {/* Search & Filter Toolbar */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-8">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.employees.searchPlaceholder}
                className="pl-10"
              />
            </div>

            <div className="md:col-span-2">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label={t.employees.filterStatus}
              >
                <option value="ALL">{t.employees.allStatuses}</option>
                <option value="Active">{t.employees.status.Active}</option>
                <option value="Inactive">{t.employees.status.Inactive}</option>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Select
                value={mappingFilter}
                onChange={(e) => setMappingFilter(e.target.value)}
                aria-label="Filter mapping"
              >
                <option value="ALL">All Device Users</option>
                <option value="Mapped">Mapped Only</option>
                <option value="Unmapped">Unmapped Only</option>
              </Select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span className="font-medium">
              {formatText(t.employees.totalShowing, {
                count: filteredEmployees.length,
                total: employees.length,
              })}
            </span>
            {filteredEmployees.length > PAGE_SIZE && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="inline-flex min-h-[36px] items-center rounded-md px-2.5 py-1 text-sm font-semibold text-[#3478F6] hover:bg-accent transition-colors cursor-pointer"
              >
                {showAll ? t.employees.paginatedView : t.employees.showAll}
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Employees Table (Desktop/Tablet) & Cards (Mobile) */}
      {filteredEmployees.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t.app.noData}
          actionLabel={t.employees.addEmployee}
          onAction={handleOpenAdd}
        />
      ) : (
        <>
          {isDesktop ? (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.employees.table.photo}</TableHead>
                    <TableHead>{t.employees.table.employeeId}</TableHead>
                    <TableHead>{t.employees.table.name}</TableHead>
                    <TableHead>{t.employees.table.phone}</TableHead>
                    <TableHead>{t.employees.table.salary}</TableHead>
                    <TableHead>{t.employees.table.status}</TableHead>
                    <TableHead className="text-right">
                      {t.employees.table.actions}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleEmployees.map((emp) => (
                    <EmployeeDesktopRow
                      key={emp.id}
                      emp={emp}
                      displayName={translateName(emp.fullName, emp.fullNameTa)}
                      earnedWage={earnedMonthWages.get(emp.id) || 0}
                      viewLabel={t.app.view}
                      editLabel={t.app.edit}
                      deleteLabel={t.app.delete}
                      onEdit={handleOpenEdit}
                      onDelete={handleRequestDelete}
                    />
                  ))}
                </TableBody>
              </Table>
            </Card>
          ) : (
            /* Mobile & Tablet Cards (1-col mobile, 2-col tablet <1280px) */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleEmployees.map((emp) => (
                <EmployeeMobileCard
                  key={emp.id}
                  emp={emp}
                  displayName={translateName(emp.fullName, emp.fullNameTa)}
                  earnedWage={earnedMonthWages.get(emp.id) || 0}
                  viewLabel={t.app.view}
                  editLabel={t.app.edit}
                  deleteLabel={t.app.delete}
                  onEdit={handleOpenEdit}
                  onDelete={handleRequestDelete}
                />
              ))}
            </div>
          )}

          {/* Clean Pagination Controls */}
          {!showAll && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
              <span className="text-sm font-medium text-muted-foreground">
                {formatText(t.employees.pageOf, {
                  page: safePage,
                  pages: totalPages,
                })}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  {t.employees.prevPage}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {t.employees.nextPage}
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Employee Modal (lazily loaded on open) */}
      {formOpen && (
        <Suspense fallback={null}>
          <EmployeeFormModal
            open={formOpen}
            onOpenChange={setFormOpen}
            employee={editingEmployee}
            onSaved={() => setRefreshTick((v) => v + 1)}
          />
        </Suspense>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t.employees.deleteTitle}
        description={
          deleteTarget
            ? formatText(t.employees.deleteMessage, {
                name: translateName(
                  deleteTarget.fullName,
                  deleteTarget.fullNameTa
                ),
                id: deleteTarget.id,
              })
            : ""
        }
        confirmLabel={t.app.delete}
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
