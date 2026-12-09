export type Language = "en" | "ta";
export type Theme = "light" | "dark";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info" | "warning";
}

export interface Holiday {
  id: string;
  name: string;
  nameTa: string;
  date: string; // YYYY-MM-DD
  type: "Public" | "Company";
}

export interface ShiftConfig {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
}
