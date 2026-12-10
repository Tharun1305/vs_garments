import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { hrmsHydrationService } from "@/services/hrmsHydrationService";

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
const LeaveManagementPage = lazy(() =>
  import("@/pages/Leaves/LeaveManagementPage").then((m) => ({
    default: m.LeaveManagementPage,
  }))
);
const PayrollPage = lazy(() =>
  import("@/pages/Payroll/PayrollPage").then((m) => ({
    default: m.PayrollPage,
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
  const { isSignedOut, signOut } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [hydrating, setHydrating] = useState(false);
  const [hydrationError, setHydrationError] = useState<string | null>(null);

  const runHydration = useCallback(() => {
    setHydrating(true);
    setHydrationError(null);
    void hrmsHydrationService.hydrateFromBackend().then((ok) => {
      if (!ok) {
        const st = hrmsHydrationService.getStatus();
        if (st.status === "error") {
          setHydrationError(st.error || "Unable to reach HRMS backend");
        }
      }
      setHydrating(false);
    });
  }, []);

  useEffect(() => {
    if (!isSignedOut) {
      runHydration();
    }
  }, [isSignedOut, runHydration]);

  useEffect(() => {
    const onApiError = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string }>).detail;
      if (detail?.message) {
        showToast(detail.message, "error");
      }
    };
    window.addEventListener("vsg-api-error", onApiError);
    return () => window.removeEventListener("vsg-api-error", onApiError);
  }, [showToast]);

  if (isSignedOut) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <AdminLockScreen />
      </Suspense>
    );
  }

  if (hydrating) {
    return <RouteFallback />;
  }

  if (hydrationError) {
    return (
      <div className="ambient-canvas flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="space-y-4 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {t.auth.backendOfflineTitle}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {hydrationError}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <Button onClick={runHydration}>
                <RefreshCw className="h-4 w-4" />
                {t.auth.retryCheck}
              </Button>
              <Button variant="outline" onClick={signOut}>
                {t.auth.signOut}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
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
          <Route path="payroll" element={<PayrollPage />} />
          <Route path="leaves" element={<LeaveManagementPage />} />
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
