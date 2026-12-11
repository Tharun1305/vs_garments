import React, { useState } from "react";
import { Download, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { WeeklyEmployeeSalaryRow, WeeklySalaryReport } from "@/types";
import { formatCurrencyINR, formatDateDDMMYYYY } from "@/utils/dateFormatter";

interface WeeklySalaryCardProps {
  allWeeks: WeeklySalaryReport[];
  activeWeekReport: WeeklySalaryReport;
  filteredRows: WeeklyEmployeeSalaryRow[];
  weeklySearch: string;
  onSelectWeek: (weekStart: string) => void;
  onSearchChange: (q: string) => void;
  onDownloadCsv: () => void;
}

export const WeeklySalaryCard: React.FC<WeeklySalaryCardProps> = ({
  allWeeks,
  activeWeekReport,
  filteredRows,
  weeklySearch,
  onSelectWeek,
  onSearchChange,
  onDownloadCsv,
}) => {
  const { language, t, translateName } = useLanguage();
  const [showAll, setShowAll] = useState(false);
  const visibleRows = showAll ? filteredRows : filteredRows.slice(0, 12);

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <History className="h-4 w-4 text-[#3478F6]" />
            <span>{t.dashboard.weeklySalaryTitle}</span>
            <Badge
              variant={activeWeekReport.isCurrentWeek ? "default" : "secondary"}
            >
              {activeWeekReport.isCurrentWeek
                ? t.dashboard.currentWeekTag
                : t.dashboard.previousWeekTag}
            </Badge>
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDateDDMMYYYY(activeWeekReport.weekStart)} (Mon) –{" "}
            {formatDateDDMMYYYY(activeWeekReport.weekEnd)} (Sun) •{" "}
            {t.dashboard.totalWeeklyPayableLabel}:{" "}
            <strong className="text-[#3478F6]">
              {formatCurrencyINR(activeWeekReport.totalPayable)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={activeWeekReport.weekStart}
            onChange={(e) => onSelectWeek(e.target.value)}
            aria-label={t.dashboard.selectWeekLabel}
            className="h-9 w-full sm:w-56 text-xs"
          >
            {allWeeks.map((w) => (
              <option key={w.weekStart} value={w.weekStart}>
                {w.isCurrentWeek
                  ? `${t.dashboard.currentWeekTag}: `
                  : `${t.dashboard.previousWeekTag}: `}
                {formatDateDDMMYYYY(w.weekStart)} –{" "}
                {formatDateDDMMYYYY(w.weekEnd)} (
                {formatCurrencyINR(w.totalPayable)})
              </option>
            ))}
          </Select>
          <Input
            value={weeklySearch}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.app.searchPlaceholder}
            className="h-9 w-full sm:w-44 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={onDownloadCsv}
            className="h-9"
          >
            <Download className="h-3.5 w-3.5" />
            {t.dashboard.downloadWeeklyCsv}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0 sm:px-6 sm:pb-4">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.employees.table.employeeId}</TableHead>
                <TableHead>{t.employees.table.name}</TableHead>
                <TableHead className="text-right">Mon</TableHead>
                <TableHead className="text-right">Tue</TableHead>
                <TableHead className="text-right">Wed</TableHead>
                <TableHead className="text-right">Thu</TableHead>
                <TableHead className="text-right">Fri</TableHead>
                <TableHead className="text-right">Sat</TableHead>
                <TableHead className="text-right">Sun</TableHead>
                <TableHead className="text-right">
                  {t.dashboard.weeklyTotalCol}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((row) => (
                <TableRow key={row.employeeId}>
                  <TableCell className="font-semibold text-primary whitespace-nowrap">
                    {row.employeeId}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap">
                    {translateName(row.employeeName, row.employeeNameTa)}
                  </TableCell>
                  {row.days.map((d) => (
                    <TableCell
                      key={d.date}
                      className="text-right text-xs tabular-nums whitespace-nowrap"
                      title={`${d.label} (${d.date})`}
                    >
                      {d.pendingVerification ? (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          ?
                        </span>
                      ) : d.dailyWage > 0 ? (
                        <span
                          className={
                            d.dailyWage >= 550
                              ? "font-semibold text-emerald-600 dark:text-emerald-400"
                              : "text-foreground"
                          }
                        >
                          ₹{d.dailyWage}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">₹0</span>
                      )}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-bold text-[#3478F6] tabular-nums whitespace-nowrap">
                    {formatCurrencyINR(row.weeklyTotal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {filteredRows.length > 12 && (
          <div className="px-4 py-2.5 text-xs text-muted-foreground flex items-center justify-between border-t border-border">
            <span>
              {visibleRows.length} / {filteredRows.length}
            </span>
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="font-semibold text-primary hover:underline cursor-pointer"
            >
              {showAll
                ? `${language === "ta" ? "சுருக்கு" : "Show Less"} ↑`
                : `${t.dashboard.viewAll} →`}
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
