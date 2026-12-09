import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { MainLayout } from "@/components/layout/MainLayout";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";

const AdminLockScreen = lazy(() =>
  import("@/pages/Auth/AdminLockScreen").then((m) => ({
    default: m.AdminLockScreen,
  }))
);
const DashboardPage = lazy(() =>
  import("@/pages/Dashboard/DashboardPage").then((m) => ({
    default: m.DashboardPage,
  }))
);
const EmployeesPage = lazy(() =>
  import("@/pages/Employees/EmployeesPage").then((m) => ({
    default: m.EmployeesPage,
  }))
);
const EmployeeProfilePage = lazy(() =>
  import("@/pages/Employees/EmployeeProfilePage").then((m) => ({
    default: m.EmployeeProfilePage,
  }))
);
const AttendancePage = lazy(() =>
  import("@/pages/Attendance/AttendancePage").then((m) => ({
    default: m.AttendancePage,
  }))
);
const BiometricPage = lazy(() =>
  import("@/pages/Biometric/BiometricPage").then((m) => ({
    default: m.BiometricPage,
  }))
);
const GstInvoicePage = lazy(() =>
  import("@/pages/GstInvoice/GstInvoicePage").then((m) => ({
    default: m.GstInvoicePage,
  }))
);
const ReportsPage = lazy(() =>
  import("@/pages/Reports/ReportsPage").then((m) => ({
    default: m.ReportsPage,
  }))
);
const SettingsPage = lazy(() =>
  import("@/pages/Settings/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  }))
);

const RouteFallback: React.FC = () => (
  <div className="flex min-h-[40vh] items-center justify-center">
    <LoadingSpinner />
  </div>
);

const AppRoutes: React.FC = () => {
  const { isSignedOut } = useAuth();

  if (isSignedOut) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <AdminLockScreen />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="employees/:id" element={<EmployeeProfilePage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="biometric" element={<BiometricPage />} />
          <Route path="gst-invoice" element={<GstInvoicePage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
