import React from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/hooks/useLanguage";
import type { AttendanceRecord, Employee } from "@/types";

interface AlertItem {
  record: AttendanceRecord;
  employee: Employee | undefined;
}

interface AlertsVerificationCardProps {
  missingPunchList: AlertItem[];
  pendingVerificationList: AlertItem[];
  onEditRecord: (record: AttendanceRecord) => void;
  onQuickVerifyWage: (
    employeeId: string,
    date: string,
    approvedWage: number
  ) => void;
}

export const AlertsVerificationCard: React.FC<AlertsVerificationCardProps> = ({
  missingPunchList,
  pendingVerificationList,
  onEditRecord,
  onQuickVerifyWage,
}) => {
  const { t, translateName } = useLanguage();
  const totalAlerts = missingPunchList.length + pendingVerificationList.length;

  return (
    <Card
      className={
        totalAlerts > 0 ? "min-w-0 border-amber-500/40" : "min-w-0"
      }
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <AlertTriangle
            className={
              totalAlerts > 0
                ? "h-4 w-4 text-amber-500"
                : "h-4 w-4 text-muted-foreground"
            }
          />
          <span>{t.dashboard.alertsAndVerificationTitle}</span>
        </CardTitle>
        <Badge variant={totalAlerts > 0 ? "warning" : "secondary"}>
          {totalAlerts}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-2.5 max-h-[260px] overflow-y-auto">
        {totalAlerts === 0 ? (
          <p className="rounded-lg border border-border bg-muted/30 px-3 py-4 text-center text-sm text-muted-foreground">
            {t.dashboard.noMissingPunches}
          </p>
        ) : (
          <>
            {missingPunchList.map(({ record, employee }) =>
              employee ? (
                <div
                  key={record.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="break-words text-sm font-bold text-foreground">
                        {translateName(employee.fullName, employee.fullNameTa)} (
                        {employee.id})
                      </p>
                      <Badge variant="warning" className="text-[10px]">
                        {t.attendance.shifts["Missing Punch"]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t.attendance.table.checkIn}:{" "}
                      <strong>{record.checkIn || "-"}</strong> •{" "}
                      {t.attendance.table.checkOut}:{" "}
                      <strong className="text-amber-600 dark:text-amber-400">
                        {record.checkOut || "-"}
                      </strong>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs"
                    onClick={() => onEditRecord(record)}
                  >
                    {t.dashboard.fixPunch}
                  </Button>
                </div>
              ) : null
            )}

            {pendingVerificationList.map(({ record, employee }) =>
              employee ? (
                <div
                  key={record.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-[#3478F6]" />
                      <p className="break-words text-sm font-bold text-foreground">
                        {translateName(employee.fullName, employee.fullNameTa)} (
                        {employee.id})
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {t.dashboard.pendingVerificationLabel}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {record.checkIn || "-"} → {record.checkOut || "-"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() =>
                        onQuickVerifyWage(employee.id, record.date, 420)
                      }
                    >
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      ₹420
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() =>
                        onQuickVerifyWage(employee.id, record.date, 550)
                      }
                    >
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      ₹550
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 px-2 text-xs"
                      onClick={() => onEditRecord(record)}
                    >
                      {t.app.edit}
                    </Button>
                  </div>
                </div>
              ) : null
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
