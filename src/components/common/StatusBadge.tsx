import React from "react";
import { Fingerprint, PenSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/hooks/useLanguage";
import type {
  AttendanceSource,
  AttendanceStatus,
  BiometricDeviceStatus,
  EmployeeStatus,
  LeaveStatus,
} from "@/types";

export const AttendanceStatusBadge: React.FC<{ status: AttendanceStatus }> = ({
  status,
}) => {
  const { t } = useLanguage();
  const variantMap: Record<
    AttendanceStatus,
    "success" | "destructive" | "warning" | "info" | "purple"
  > = {
    Present: "success",
    Absent: "destructive",
    "Half Day": "warning",
    "Paid Leave": "info",
    "Unpaid Leave": "purple",
  };

  return (
    <Badge variant={variantMap[status]}>{t.attendance.statuses[status]}</Badge>
  );
};

export const AttendanceSourceBadge: React.FC<{ source: AttendanceSource }> = ({
  source,
}) => {
  const { t } = useLanguage();
  if (source === "Biometric") {
    return (
      <Badge variant="info">
        <Fingerprint className="h-3.5 w-3.5" />
        {t.attendance.sources.Biometric}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <PenSquare className="h-3.5 w-3.5" />
      {t.attendance.sources.Manual}
    </Badge>
  );
};

export const EmployeeStatusBadge: React.FC<{ status: EmployeeStatus }> = ({
  status,
}) => {
  const { t } = useLanguage();
  return (
    <Badge variant={status === "Active" ? "success" : "secondary"}>
      {t.employees.status[status]}
    </Badge>
  );
};

export const DeviceStatusBadge: React.FC<{ status: BiometricDeviceStatus }> = ({
  status,
}) => {
  const { t } = useLanguage();
  const variantMap: Record<
    BiometricDeviceStatus,
    "success" | "destructive" | "warning" | "info"
  > = {
    Connected: "success",
    Disconnected: "destructive",
    Syncing: "info",
    Error: "warning",
  };
  return (
    <Badge variant={variantMap[status]}>{t.biometric.statuses[status]}</Badge>
  );
};

export const LeaveStatusBadge: React.FC<{ status: LeaveStatus }> = ({
  status,
}) => {
  const { t } = useLanguage();
  const variantMap: Record<LeaveStatus, "warning" | "success" | "destructive"> =
    {
      Pending: "warning",
      Approved: "success",
      Rejected: "destructive",
    };
  return <Badge variant={variantMap[status]}>{t.leave.statuses[status]}</Badge>;
};

