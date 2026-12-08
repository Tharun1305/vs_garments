import React, { useEffect, useMemo, useState } from "react";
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
import { EmployeeFormModal } from "@/components/forms/EmployeeFormModal";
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
import { useToast } from "@/hooks/useToast";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import type { Employee } from "@/types";
import { formatCurrencyINR } from "@/utils/dateFormatter";

const PAGE_SIZE = 15;

export const EmployeesPage: React.FC = () => {
  const { t, translateDept, translateDesignation, formatText } = useLanguage();
  const { showToast } = useToast();

  const [refreshTick, setRefreshTick] = useState(0);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);

  const settings = settingsService.get();

  const employees = useMemo(() => {
    void refreshTick;
    return employeeService.getAll();
  }, [refreshTick]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (deptFilter !== "ALL" && emp.department !== deptFilter) return false;
      if (statusFilter !== "ALL" && emp.status !== statusFilter) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.id.toLowerCase().includes(q) ||
        emp.phone.toLowerCase().includes(q) ||
        emp.biometricId.toLowerCase().includes(q) ||
        String(emp.rNo || "").includes(q)
      );
    });
  }, [employees, search, deptFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, deptFilter, statusFilter]);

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

  const handleOpenAdd = () => {
    setEditingEmployee(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormOpen(true);
  };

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
        subtitle={t.employees.subtitle}
        actions={
          <Button size="lg" onClick={handleOpenAdd}>
            <UserPlus className="h-5 w-5" />
            {t.employees.addEmployee}
          </Button>
        }
      />

      {/* Search & Filter Toolbar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.employees.searchPlaceholder}
                className="pl-10"
              />
            </div>

            <div className="md:col-span-3">
              <Select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label={t.employees.filterDepartment}
              >
                <option value="ALL">{t.employees.allDepartments}</option>
                {settings.employee.departments.map((d) => (
                  <option key={d} value={d}>
                    {translateDept(d)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="md:col-span-3">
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
                className="font-semibold text-primary hover:underline"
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
          <Card className="hidden md:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.employees.table.photo}</TableHead>
                  <TableHead>{t.employees.table.employeeId}</TableHead>
                  <TableHead>{t.employees.table.name}</TableHead>
                  <TableHead>{t.employees.table.department}</TableHead>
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
                  <TableRow key={emp.id}>
                    <TableCell>
                      <EmployeeAvatar
                        name={emp.fullName}
                        photo={emp.photo}
                        size="sm"
                      />
                    </TableCell>
                    <TableCell className="font-semibold text-primary whitespace-nowrap">
                      {emp.id}
                    </TableCell>
                    <TableCell>
                      <Link
                        to={`/employees/${emp.id}`}
                        className="font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {emp.fullName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {translateDesignation(emp.designation)}
                      </p>
                    </TableCell>
                    <TableCell>{translateDept(emp.department)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {emp.phone}
                    </TableCell>
                    <TableCell className="font-semibold whitespace-nowrap">
                      {formatCurrencyINR(emp.monthlySalary)}
                    </TableCell>
                    <TableCell>
                      <EmployeeStatusBadge status={emp.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="outline" size="sm" asChild>
                          <Link to={`/employees/${emp.id}`}>
                            <Eye className="h-4 w-4" />
                            {t.app.view}
                          </Link>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenEdit(emp)}
                        >
                          <Pencil className="h-4 w-4" />
                          {t.app.edit}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
                          onClick={() => setDeleteTarget(emp)}
                          title={t.app.delete}
                          aria-label={t.app.delete}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {visibleEmployees.map((emp) => (
              <Card key={emp.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <EmployeeAvatar
                        name={emp.fullName}
                        photo={emp.photo}
                        size="md"
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/employees/${emp.id}`}
                          className="block truncate text-base font-bold text-foreground hover:text-primary"
                        >
                          {emp.fullName}
                        </Link>
                        <p className="text-sm text-muted-foreground">
                          {emp.id} • {translateDept(emp.department)}
                        </p>
                      </div>
                    </div>
                    <EmployeeStatusBadge status={emp.status} />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
                    <span>{emp.phone}</span>
                    <span className="font-semibold text-foreground">
                      {formatCurrencyINR(emp.monthlySalary)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button variant="outline" size="sm" className="flex-1" asChild>
                      <Link to={`/employees/${emp.id}`}>
                        <Eye className="h-4 w-4" />
                        {t.app.view}
                      </Link>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleOpenEdit(emp)}
                    >
                      <Pencil className="h-4 w-4" />
                      {t.app.edit}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteTarget(emp)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Clean Pagination Controls */}
          {!showAll && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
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

      {/* Add / Edit Employee Modal */}
      <EmployeeFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        employee={editingEmployee}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />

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
                name: deleteTarget.fullName,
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
