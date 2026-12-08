export const STORAGE_KEYS = {
  LANGUAGE: "vsg_hrms_language",
  THEME: "vsg_hrms_theme",
  EMPLOYEES: "vsg_hrms_employees_v1",
  ATTENDANCE: "vsg_hrms_attendance_v1",
  HOLIDAYS: "vsg_hrms_holidays_v1",
  DEVICES: "vsg_hrms_devices_v1",
  PUNCH_LOGS: "vsg_hrms_punch_logs_v1",
  PAYROLL_RUNS: "vsg_hrms_payroll_runs_v1",
  LEAVES: "vsg_hrms_leaves_v1",
  SETTINGS: "vsg_hrms_settings_v1",
} as const;

export const storageService = {
  get<T>(key: string, fallback: () => T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        const initial = fallback();
        localStorage.setItem(key, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw) as T;
    } catch {
      const initial = fallback();
      return initial;
    }
  },

  set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("vsg-storage-updated"));
      }
    } catch (err) {
      console.error("Failed to save to LocalStorage:", err);
    }
  },

  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};
