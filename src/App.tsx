import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { LanguageProvider } from "@/context/LanguageContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { AttendancePage } from "@/pages/Attendance/AttendancePage";
import { BiometricPage } from "@/pages/Biometric/BiometricPage";
import { DashboardPage } from "@/pages/Dashboard/DashboardPage";
import { EmployeeProfilePage } from "@/pages/Employees/EmployeeProfilePage";
import { EmployeesPage } from "@/pages/Employees/EmployeesPage";
import { LeaveManagementPage } from "@/pages/Leaves/LeaveManagementPage";
import { PayrollPage } from "@/pages/Payroll/PayrollPage";
import { ReportsPage } from "@/pages/Reports/ReportsPage";
import { SettingsPage } from "@/pages/Settings/SettingsPage";

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<MainLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="employees/:id" element={<EmployeeProfilePage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="biometric" element={<BiometricPage />} />
                <Route path="payroll" element={<PayrollPage />} />
                <Route path="leaves" element={<LeaveManagementPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
