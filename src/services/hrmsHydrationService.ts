import { apiRequest, getAuthToken } from "@/services/apiClient";
import { STORAGE_KEYS, storageService } from "@/services/storageService";

export interface BootstrapResponse {
  employees: unknown[];
  attendance: unknown[];
  holidays: unknown[];
  weeklyReports: unknown[];
  leaves: unknown[];
  payrollRuns: unknown[];
  parties: unknown[];
  catalogItems: unknown[];
  invoices: unknown[];
  payments: unknown[];
  devices: unknown[];
  punchLogs: unknown[];
  settings: unknown | null;
}

export type HydrationStatus =
  | "idle"
  | "loading"
  | "ready"
  | "unauthenticated"
  | "error";

let currentStatus: HydrationStatus = "idle";
let lastError: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export const hrmsHydrationService = {
  getStatus(): { status: HydrationStatus; error: string | null } {
    return { status: currentStatus, error: lastError };
  },

  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  async hydrateFromBackend(): Promise<boolean> {
    const token = getAuthToken();
    if (!token) {
      currentStatus = "unauthenticated";
      lastError = null;
      notify();
      return false;
    }

    currentStatus = "loading";
    lastError = null;
    notify();

    try {
      const data = await apiRequest<BootstrapResponse>("/hrms/bootstrap");

      storageService.set(STORAGE_KEYS.EMPLOYEES, data.employees || []);
      storageService.set(STORAGE_KEYS.ATTENDANCE, data.attendance || []);
      storageService.set(STORAGE_KEYS.HOLIDAYS, data.holidays || []);
      storageService.set(STORAGE_KEYS.WEEKLY_REPORTS, data.weeklyReports || []);
      storageService.set(STORAGE_KEYS.LEAVES, data.leaves || []);
      storageService.set(STORAGE_KEYS.PAYROLL_RUNS, data.payrollRuns || []);
      storageService.set(STORAGE_KEYS.GST_PARTIES, data.parties || []);
      storageService.set(STORAGE_KEYS.GST_ITEMS, data.catalogItems || []);
      storageService.set(STORAGE_KEYS.GST_INVOICES, data.invoices || []);
      storageService.set(STORAGE_KEYS.DEVICES, data.devices || []);
      storageService.set(STORAGE_KEYS.PUNCH_LOGS, data.punchLogs || []);
      if (data.settings) {
        storageService.set(STORAGE_KEYS.SETTINGS, data.settings);
      }

      currentStatus = "ready";
      lastError = null;
      notify();
      return true;
    } catch (err) {
      currentStatus = "error";
      lastError =
        err instanceof Error ? err.message : "Unable to connect to HRMS backend";
      notify();
      return false;
    }
  },
};
