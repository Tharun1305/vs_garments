import { INITIAL_EMPLOYEES } from "@/data/employees";
import { syncMutation } from "@/services/apiClient";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { Employee } from "@/types";

const ACTIVE65_MIGRATION_KEY = "vsg_hrms_active65_migrated_v1";

export const employeeService = {
  getAll(): Employee[] {
    const list = storageService.get<Employee[]>(
      STORAGE_KEYS.EMPLOYEES,
      () => INITIAL_EMPLOYEES
    );
    try {
      if (
        typeof localStorage !== "undefined" &&
        !localStorage.getItem(ACTIVE65_MIGRATION_KEY)
      ) {
        let changed = false;
        const migrated = list.map((emp) => {
          if (
            (emp.id === "VSG015" || emp.id === "VSG038") &&
            emp.status === "Inactive"
          ) {
            changed = true;
            return { ...emp, status: "Active" as const };
          }
          return emp;
        });
        localStorage.setItem(ACTIVE65_MIGRATION_KEY, "1");
        if (changed) {
          storageService.set(STORAGE_KEYS.EMPLOYEES, migrated);
          return migrated;
        }
      }
    } catch {
      // ignore storage access issues in non-browser contexts
    }
    return list;
  },

  getById(id: string): Employee | undefined {
    return this.getAll().find((emp) => emp.id === id);
  },

  getNextEmployeeId(): string {
    const all = this.getAll();
    const maxNum = all.reduce((max, emp) => {
      const match = emp.id.match(/VSG(\d+)/i);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    return `VSG${String(maxNum + 1).padStart(3, "0")}`;
  },

  getNextBiometricId(): string {
    const all = this.getAll();
    const maxNum = all.reduce((max, emp) => {
      const match = emp.biometricId.match(/(\d+)/);
      const num = match ? parseInt(match[1], 10) : 1000;
      return Math.max(max, num);
    }, 1000);
    return `BIO-${maxNum + 1}`;
  },

  create(
    payload: Omit<Employee, "rNo" | "leaveBalance"> & {
      leaveBalance?: Employee["leaveBalance"];
    }
  ): Employee {
    const all = this.getAll();
    if (all.some((e) => e.id.toLowerCase() === payload.id.toLowerCase())) {
      throw new Error("DUPLICATE_ID");
    }
    const maxRNo = all.reduce((m, e) => Math.max(m, e.rNo || 0), 0);
    const created: Employee = {
      ...payload,
      rNo: maxRNo + 1,
      leaveBalance: payload.leaveBalance || {
        casual: 8,
        sick: 6,
        earned: 10,
      },
    };
    const next = [created, ...all];
    storageService.set(STORAGE_KEYS.EMPLOYEES, next);
    syncMutation("/employees", {
      method: "POST",
      body: JSON.stringify(created),
    });
    return created;
  },

  update(id: string, updates: Partial<Employee>): Employee {
    const all = this.getAll();
    let updatedEmployee: Employee | null = null;
    const next = all.map((emp) => {
      if (emp.id === id) {
        updatedEmployee = { ...emp, ...updates };
        return updatedEmployee;
      }
      return emp;
    });
    if (!updatedEmployee) {
      throw new Error("EMPLOYEE_NOT_FOUND");
    }
    storageService.set(STORAGE_KEYS.EMPLOYEES, next);
    syncMutation(`/employees/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(updatedEmployee),
    });
    return updatedEmployee;
  },

  remove(id: string): void {
    const all = this.getAll();
    const next = all.filter((emp) => emp.id !== id);
    storageService.set(STORAGE_KEYS.EMPLOYEES, next);
    syncMutation(`/employees/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  reset(): Employee[] {
    storageService.set(STORAGE_KEYS.EMPLOYEES, INITIAL_EMPLOYEES);
    return INITIAL_EMPLOYEES;
  },
};

