export const STORAGE_KEYS = {
  LANGUAGE: "vsg_hrms_language",
  THEME: "vsg_hrms_theme",
  EMPLOYEES: "vsg_hrms_employees_v1",
  ATTENDANCE: "vsg_hrms_attendance_v1",
  HOLIDAYS: "vsg_hrms_holidays_v1",
  DEVICES: "vsg_hrms_devices_v2",
  ROUTER_IP: "vsg_hrms_router_ip_v1",
  PUNCH_LOGS: "vsg_hrms_punch_logs_v2",
  PAYROLL_RUNS: "vsg_hrms_payroll_runs_v1",
  LEAVES: "vsg_hrms_leaves_v1",
  SETTINGS: "vsg_hrms_settings_v1",
  GST_INVOICES: "vsg_hrms_gst_invoices_v1",
  GST_PARTIES: "vsg_hrms_gst_parties_v1",
  GST_ITEMS: "vsg_hrms_gst_items_v1",
  WEEKLY_REPORTS: "vsg_hrms_weekly_salary_reports_v1",
  CURRENT_WEEK_START: "vsg_hrms_current_week_start_v1",
  BIOMETRIC_AUTO_SYNC: "vsg_hrms_biometric_autosync_v1",
} as const;

const memoryCache = new Map<string, unknown>();

if (typeof window !== "undefined") {
  window.addEventListener("storage", (ev) => {
    if (ev.key) {
      memoryCache.delete(ev.key);
    } else {
      memoryCache.clear();
    }
  });
}

export const storageService = {
  get<T>(key: string, fallback: () => T): T {
    if (memoryCache.has(key)) {
      return memoryCache.get(key) as T;
    }
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        const initial = fallback();
        localStorage.setItem(key, JSON.stringify(initial));
        memoryCache.set(key, initial);
        return initial;
      }
      const parsed = JSON.parse(raw) as T;
      memoryCache.set(key, parsed);
      return parsed;
    } catch {
      const initial = fallback();
      memoryCache.set(key, initial);
      return initial;
    }
  },

  set<T>(key: string, value: T): void {
    memoryCache.set(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("vsg-storage-updated", { detail: { key } })
        );
      }
    } catch (err) {
      console.error("Failed to save to LocalStorage:", err);
    }
  },

  remove(key: string): void {
    memoryCache.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};
