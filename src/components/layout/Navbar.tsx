import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import * as Popover from "@radix-ui/react-popover";
import {
  Bell,
  ChevronRight,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  UserCircle2,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { attendanceService } from "@/services/attendanceService";
import { biometricService } from "@/services/biometricService";
import { employeeService } from "@/services/employeeService";
import { leaveService } from "@/services/leaveService";
import { settingsService } from "@/services/settingsService";
import { cn } from "@/utils/cn";
import { getTodayISO } from "@/utils/dateFormatter";

interface NavbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobileMenu: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  collapsed,
  onToggleCollapse,
  onOpenMobileMenu,
}) => {
  const { language, setLanguage, t, translateDept } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const handler = () => setSyncTick((v) => v + 1);
    window.addEventListener("vsg-storage-updated", handler);
    return () => window.removeEventListener("vsg-storage-updated", handler);
  }, []);

  void syncTick;
  const settings = settingsService.get();
  const allEmployees = employeeService.getAll();

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allEmployees
      .filter(
        (emp) =>
          emp.fullName.toLowerCase().includes(q) ||
          emp.id.toLowerCase().includes(q) ||
          emp.phone.includes(q) ||
          emp.biometricId.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [allEmployees, searchQuery]);

  // Notifications summary
  const notifications = useMemo(() => {
    void syncTick;
    const todayAbsent = attendanceService
      .getByDate(getTodayISO())
      .filter((r) => r.status === "Absent").length;
    const disconnectedDevices = biometricService
      .getDevices()
      .filter((d) => d.status === "Disconnected" || d.status === "Error").length;
    const pendingLeaves = leaveService.getPendingCount();

    const items: Array<{ id: string; text: string; to: string }> = [];
    if (pendingLeaves > 0) {
      items.push({
        id: "leaves",
        text: `${pendingLeaves} ${t.topbar.pendingLeaveAlert}`,
        to: "/leaves",
      });
    }
    if (todayAbsent > 0) {
      items.push({
        id: "absent",
        text: `${todayAbsent} ${t.topbar.absentTodayAlert}`,
        to: "/attendance",
      });
    }
    if (disconnectedDevices > 0) {
      items.push({
        id: "devices",
        text: `${disconnectedDevices} ${t.topbar.disconnectedDeviceAlert}`,
        to: "/biometric",
      });
    }
    return items;
  }, [t, syncTick]);

  // Current Page Title & Breadcrumb
  const routeInfo = useMemo(() => {
    const p = location.pathname;
    if (p === "/") return { title: t.nav.overview, parent: null };
    if (p === "/employees") return { title: t.nav.employees, parent: null };
    if (p.startsWith("/employees/")) {
      const empId = p.replace("/employees/", "");
      const emp = employeeService.getById(empId);
      return {
        title: emp ? emp.fullName : empId,
        parent: { label: t.nav.employees, to: "/employees" },
      };
    }
    if (p.startsWith("/attendance"))
      return { title: t.nav.attendance, parent: null };
    if (p.startsWith("/biometric"))
      return { title: t.nav.biometric, parent: null };
    if (p.startsWith("/payroll"))
      return { title: t.nav.payroll, parent: null };
    if (p.startsWith("/leaves"))
      return { title: t.nav.leaves, parent: null };
    if (p.startsWith("/reports"))
      return { title: t.nav.reports, parent: null };
    if (p.startsWith("/settings"))
      return { title: t.nav.settings, parent: null };
    return { title: t.nav.overview, parent: null };
  }, [location.pathname, t]);

  return (
    <header className="sticky top-0 z-30 mx-2 mt-2 sm:mx-4 sm:mt-3 lg:mx-6 lg:mt-3 flex min-h-[64px] items-center justify-between gap-3 rounded-2xl glass-panel px-4 py-2 sm:px-5 no-print">
      {/* Left: Menu + Sidebar Toggle + Breadcrumb + Page Title */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-10 w-10 items-center justify-center rounded-xl glass-button text-foreground lg:hidden"
          aria-label={t.topbar.openMenu}
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden h-10 w-10 items-center justify-center rounded-xl glass-button text-foreground lg:flex"
          aria-label={t.topbar.collapseSidebar}
          title={t.topbar.collapseSidebar}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-5 w-5" />
          ) : (
            <PanelLeftClose className="h-5 w-5" />
          )}
        </button>

        <div className="min-w-0 pl-1">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Link to="/" className="hover:text-primary transition-colors">
              {t.nav.overview}
            </Link>
            {routeInfo.parent && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                <Link
                  to={routeInfo.parent.to}
                  className="hover:text-primary transition-colors"
                >
                  {routeInfo.parent.label}
                </Link>
              </>
            )}
            {location.pathname !== "/" && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium text-foreground">
                  {routeInfo.title}
                </span>
              </>
            )}
          </div>
          <p className="truncate text-base font-bold text-foreground sm:text-lg">
            {routeInfo.title}
          </p>
        </div>
      </div>

      {/* Right: Global Search + Language + Animated Theme Toggle + Notifications + Profile */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        {/* Global Employee Quick Search */}
        <div className="relative hidden md:block w-52 lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder={t.topbar.searchGlobal}
            className="h-10 w-full rounded-xl border border-white/60 dark:border-white/10 bg-white/60 dark:bg-white/5 pl-9 pr-3 text-sm backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
          {searchFocused && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-12 z-50 rounded-2xl glass-panel p-1.5 shadow-2xl">
              {searchResults.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onMouseDown={() => {
                    navigate(`/employees/${emp.id}`);
                    setSearchQuery("");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-blue-500/10 transition-colors"
                >
                  <EmployeeAvatar
                    name={emp.fullName}
                    photo={emp.photo}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {emp.fullName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {emp.id} • {translateDept(emp.department)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Language Segmented Toggle: [ English | தமிழ் ] */}
        <div
          className="inline-flex h-10 items-center rounded-xl border border-white/60 dark:border-white/10 bg-white/50 dark:bg-white/5 p-1 backdrop-blur-md"
          role="group"
          aria-label={t.topbar.language}
        >
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={cn(
              "h-8 rounded-lg px-3 text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer",
              language === "en"
                ? "bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-500 dark:to-violet-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("ta")}
            className={cn(
              "h-8 rounded-lg px-3 text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer",
              language === "ta"
                ? "bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-500 dark:to-violet-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            தமிழ்
          </button>
        </div>

        {/* Animated Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="group relative flex h-10 w-[76px] items-center rounded-full border border-white/60 dark:border-white/15 bg-white/60 dark:bg-white/5 p-1 backdrop-blur-md transition-colors duration-300 cursor-pointer"
          aria-label={
            theme === "light" ? t.topbar.darkMode : t.topbar.lightMode
          }
          title={theme === "light" ? t.topbar.darkMode : t.topbar.lightMode}
        >
          <span
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full shadow-md transition-all duration-300 ease-out",
              theme === "light"
                ? "translate-x-0 bg-gradient-to-br from-amber-400 to-orange-500 text-white rotate-0"
                : "translate-x-9 bg-gradient-to-br from-indigo-500 to-violet-600 text-white rotate-[360deg]"
            )}
          >
            {theme === "light" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </span>
          <span
            className={cn(
              "pointer-events-none absolute text-muted-foreground/60 transition-opacity duration-200",
              theme === "light" ? "right-2.5 opacity-100" : "left-2.5 opacity-100"
            )}
          >
            {theme === "light" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        {/* Notifications Popover */}
        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl glass-button text-foreground cursor-pointer"
              aria-label={t.topbar.notifications}
              title={t.topbar.notifications}
            >
              <Bell className="h-4 w-4" />
              {notifications.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-red-600 px-1 text-[11px] font-bold text-white shadow-sm">
                  {notifications.length}
                </span>
              )}
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={8}
              className="z-50 w-80 rounded-2xl glass-panel p-4 text-popover-foreground shadow-2xl"
            >
              <h4 className="mb-3 text-base font-bold">
                {t.topbar.notifications}
              </h4>
              {notifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t.topbar.noNotifications}
                </p>
              ) : (
                <div className="space-y-2">
                  {notifications.map((item) => (
                    <Link
                      key={item.id}
                      to={item.to}
                      className="block rounded-xl border border-white/50 dark:border-white/10 bg-white/60 dark:bg-white/5 p-3 text-sm font-medium hover:bg-blue-500/10 transition-colors"
                    >
                      {item.text}
                    </Link>
                  ))}
                </div>
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        {/* Admin Profile Link */}
        <Link
          to="/settings"
          className="flex h-10 items-center gap-2 rounded-xl glass-button px-3"
          title={t.topbar.profile}
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500/20 to-indigo-500/20 text-primary">
            <UserCircle2 className="h-5 w-5" />
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <p className="text-xs font-bold text-foreground">
              {settings.app.adminName}
            </p>
            <p className="text-[11px] text-primary font-semibold">
              {t.app.admin}
            </p>
          </div>
        </Link>
      </div>
    </header>
  );
};
