import { attendanceService } from "@/services/attendanceService";
import { biometricService } from "@/services/biometricService";
import { employeeService } from "@/services/employeeService";
import { leaveService } from "@/services/leaveService";
import { payrollService } from "@/services/payrollService";
import { settingsService } from "@/services/settingsService";

export function resetAllDemoData(): void {
  settingsService.reset();
  employeeService.reset();
  attendanceService.reset();
  biometricService.reset();
  leaveService.reset();
  payrollService.reset();
}

