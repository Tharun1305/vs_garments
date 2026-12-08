import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { MainLayout } from "@/components/layout/MainLayout";
import { AIProviderContextProvider } from "@/context/AIProviderContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { useAIProvider } from "@/hooks/useAIProvider";
import { AISettingsPage } from "@/pages/AISettings/AISettingsPage";
import { AttendancePage } from "@/pages/Attendance/AttendancePage";
import { AdminLoginPage } from "@/pages/Auth/AdminLoginPage";
import { BiometricPage } from "@/pages/Biometric/BiometricPage";
import { DashboardPage } from "@/pages/Dashboard/DashboardPage";
import { EmployeeProfilePage } from "@/pages/Employees/EmployeeProfilePage";
import { EmployeesPage } from "@/pages/Employees/EmployeesPage";
import { ReportsPage } from "@/pages/Reports/ReportsPage";
import { SettingsPage } from "@/pages/Settings/SettingsPage";

const AdminRoutesGate: React.FC = () => {
  const { sessionUser, authChecking } = useAIProvider();

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoadingSpinner />
      </div>
    );
  }

  if (!sessionUser || sessionUser.role !== "admin") {
    return <AdminLoginPage />;
  }

  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="employees/:id" element={<EmployeeProfilePage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="biometric" element={<BiometricPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="ai-settings" element={<AISettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AIProviderContextProvider>
          <ToastProvider>
            <BrowserRouter>
              <AdminRoutesGate />
            </BrowserRouter>
          </ToastProvider>
        </AIProviderContextProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
