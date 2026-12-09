import { attendanceService } from "@/services/attendanceService";
import { biometricService } from "@/services/biometricService";
import { employeeService } from "@/services/employeeService";
import { gstInvoiceService } from "@/services/gstInvoiceService";
import { settingsService } from "@/services/settingsService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";

export function resetAllDemoData(): void {
  settingsService.reset();
  employeeService.reset();
  attendanceService.reset();
  biometricService.reset();
  gstInvoiceService.reset();
  storageService.remove(STORAGE_KEYS.WEEKLY_REPORTS);
}
