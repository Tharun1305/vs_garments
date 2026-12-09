import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import * as Popover from "@radix-ui/react-popover";
import {
  Bell,
  CalendarDays,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  UserCircle2,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { attendanceService } from "@/services/attendanceService";
import { biometricService } from "@/services/biometricService";
import { employeeService } from "@/services/employeeService";
import { matchesNameSearch } from "@/utils/tamilNames";
import { settingsService } from "@/services/settingsService";
import { STORAGE_KEYS } from "@/services/storageService";
import { cn } from "@/utils/cn";
import { formatDateDDMMYYYY, getTodayISO } from "@/utils/dateFormatter";

interface NavbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobileMenu: () => void;
}

const NAVBAR_STORAGE_KEYS = new Set<string>([
  STORAGE_KEYS.EMPLOYEES,
  STORAGE_KEYS.ATTENDANCE,
  STORAGE_KEYS.DEVICES,
  STORAGE_KEYS.ROUTER_IP,
  STORAGE_KEYS.SETTINGS,
]);

export const Navbar: React.FC<NavbarProps> = React.memo(({
  collapsed,
  onToggleCollapse,
  onOpenMobileMenu,
}) => {
  const { language, setLanguage, t, translateDept, translateName } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const handler = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || NAVBAR_STORAGE_KEYS.has(key)) {
        setSyncTick((v) => v + 1);
      }
    };
    window.addEventListener("vsg-storage-updated", handler);
    return () => window.removeEventListener("vsg-storage-updated", handler);
  }, []);

  const settings = useMemo(() => {
    void syncTick;
    return settingsService.get();
  }, [syncTick]);

  const allEmployees = useMemo(() => {
    void syncTick;
    return employeeService.getAll();
  }, [syncTick]);

  const today = getTodayISO();
  const presentTodayCount = useMemo(() => {
    void syncTick;
    return attendanceService
      .getByDate(today)
      .filter((r) => r.status === "Present" || r.status === "Half Day").length;
  }, [today, syncTick]);

  const searchResults = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return allEmployees
      .filter(
        (emp) =>
          matchesNameSearch(emp.fullName, q, emp.fullNameTa) ||
          emp.id.toLowerCase().includes(q) ||
          emp.phone.includes(q) ||
          emp.biometricId.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [allEmployees, deferredSearchQuery]);

  // Notifications summary
  const notifications = useMemo(() => {
    void syncTick;
    const todayAbsent = attendanceService
      .getByDate(getTodayISO())
      .filter((r) => r.status === "Absent").length;
    const disconnectedDevices = biometricService
      .getDevices()
      .filter((d) => d.status === "Disconnected" || d.status === "Error").length;

    const items: Array<{ id: string; text: string; to: string }> = [];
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

  // Current Page Title shown in navbar across all viewports
  const pageTitle = useMemo(() => {
    const p = location.pathname;
    if (p === "/") return t.nav.overview;
    if (p === "/employees") return t.nav.employees;
    if (p.startsWith("/employees/")) {
      const empId = p.replace("/employees/", "");
      const emp = employeeService.getById(empId);
      return emp ? translateName(emp.fullName, emp.fullNameTa) : empId;
    }
    if (p.startsWith("/attendance")) return t.nav.attendance;
    if (p.startsWith("/biometric")) return t.nav.biometric;
    if (p.startsWith("/reports")) return t.nav.reports;
    if (p.startsWith("/settings")) return t.nav.settings;
    return t.nav.overview;
  }, [location.pathname, t]);

  const datePresentPillContent = (compact = false) => (
    <>
      <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="tabular-nums whitespace-nowrap">{formatDateDDMMYYYY(today)}</span>
      <span className="text-muted-foreground">•</span>
      <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
        {presentTodayCount}
      </span>
      <span
        className={cn(
          "text-muted-foreground",
          compact ? "text-[11px] leading-tight" : "hidden lg:inline"
        )}
      >
        {compact ? t.attendance.summary.present : t.dashboard.todayBannerSuffix}
      </span>
    </>
  );

  return (
    <header className="sticky top-0 z-30 w-full border-b border-border bg-card px-3 py-2 sm:px-5 lg:px-6 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-2.5 no-print">
      {/* Left: Mobile Menu / Desktop Collapse + Bold Page Title */}
      <div className="order-1 flex min-w-0 flex-1 sm:flex-initial items-center gap-2 sm:gap-2.5 sm:max-w-[175px] lg:max-w-none">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors lg:hidden"
          aria-label={t.topbar.openMenu}
        >
          <Menu className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors lg:flex"
          aria-label={t.topbar.collapseSidebar}
          title={t.topbar.collapseSidebar}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <p className="truncate text-xs min-[360px]:text-sm sm:text-base font-bold text-foreground lg:whitespace-nowrap">
          {pageTitle}
        </p>
      </div>

      {/* Mobile Row 2 / Tablet+ Center-Right: Search Input + Language Toggle + Mobile Date Pill */}
      <div className="order-3 sm:order-2 flex flex-wrap sm:flex-nowrap w-full sm:w-auto sm:ml-auto md:ml-0 md:flex-1 md:min-w-0 items-center justify-between sm:justify-end gap-1.5 sm:gap-2 border-t border-border pt-1.5 sm:border-t-0 sm:pt-0">
        {/* Global Employee Quick Search (Desktop/Tablet - fills available width) */}
        <div className="relative hidden md:block flex-1 min-w-[100px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder={t.topbar.searchGlobal}
            className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#3478F6] focus:outline-none focus:ring-2 focus:ring-[#3478F6]/20 transition-colors"
          />
          {searchFocused && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-50 min-w-[240px] rounded-lg border border-border bg-card p-1.5 shadow-sm">
              {searchResults.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onMouseDown={() => {
                    navigate(`/employees/${emp.id}`);
                    setSearchQuery("");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-accent transition-colors"
                >
                  <EmployeeAvatar
                    name={emp.fullName}
                    photo={emp.photo}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {translateName(emp.fullName, emp.fullNameTa)}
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
          className="inline-flex h-7 sm:h-9 shrink-0 items-center rounded-lg border border-border bg-muted p-0.5"
          role="group"
          aria-label={t.topbar.language}
        >
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={cn(
              "h-6 sm:h-7 rounded-md px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer",
              language === "en"
                ? "bg-[#3478F6] text-white"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("ta")}
            className={cn(
              "h-6 sm:h-7 rounded-md px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer",
              language === "ta"
                ? "bg-[#3478F6] text-white"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {language === "en" ? "Tamil" : "தமிழ்"}
          </button>
        </div>

        {/* Mobile Compact Date & Present Pill */}
        <Link
          to="/attendance"
          title={`${formatDateDDMMYYYY(today)} • ${presentTodayCount} ${t.dashboard.todayBannerSuffix}`}
          className="inline-flex sm:hidden min-w-0 max-w-full h-7 items-center gap-1 rounded-lg border border-border bg-muted px-2 text-[11px] font-medium text-foreground"
        >
          {datePresentPillContent(true)}
        </Link>
      </div>

      {/* Right Actions: Mobile Search Toggle + Theme + Notifications + Tablet/Desktop Date Pill + Profile */}
      <div className="order-2 sm:order-3 flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMobileSearchOpen((v) => !v)}
          className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors md:hidden cursor-pointer"
          aria-label={t.app.search}
          title={t.app.search}
        >
          <Search className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>

        {/* Clean Monochrome Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors cursor-pointer"
          aria-label={
            theme === "light" ? t.topbar.darkMode : t.topbar.lightMode
          }
          title={theme === "light" ? t.topbar.darkMode : t.topbar.lightMode}
        >
          {theme === "light" ? (
            <Moon className="h-3.5 w-3.5" />
          ) : (
            <Sun className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Notifications Popover */}
        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors cursor-pointer"
              aria-label={t.topbar.notifications}
              title={t.topbar.notifications}
            >
              <Bell className="h-3.5 w-3.5" />
              {notifications.length > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold leading-none text-white">
                  {notifications.length}
                </span>
              )}
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={8}
              className="z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-lg border border-border bg-card p-4 text-popover-foreground shadow-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-150"
            >
              <h4 className="mb-3 text-sm font-semibold">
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
                      className="block rounded-lg border border-border bg-background p-3 text-sm font-medium hover:bg-accent transition-colors"
                    >
                      {item.text}
                    </Link>
                  ))}
                </div>
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        {/* Compact Date & Present Count Pill (between Notifications & Admin on sm+) */}
        <Link
          to="/attendance"
          title={`${formatDateDDMMYYYY(today)} • ${presentTodayCount} ${t.dashboard.todayBannerSuffix}`}
          className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-muted px-2.5 text-xs font-medium text-foreground hover:bg-accent transition-colors shrink-0"
        >
          {datePresentPillContent(false)}
        </Link>

        {/* Compact Admin Profile & Logout Popover */}
        <Popover.Root open={profileMenuOpen} onOpenChange={setProfileMenuOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="flex h-8 sm:h-9 items-center gap-2 rounded-lg border border-border bg-card px-1.5 sm:px-2.5 hover:bg-accent transition-colors cursor-pointer"
              title={t.topbar.profile}
            >
              <div className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-md bg-muted text-foreground">
                <UserCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-semibold text-foreground">
                  {translateName(settings.app.adminName)}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {t.app.admin}
                </p>
              </div>
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={8}
              className="z-50 w-60 rounded-lg border border-border bg-card p-2 text-popover-foreground shadow-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-150"
            >
              <div className="border-b border-border px-2.5 pb-2.5 mb-2">
                <p className="text-sm font-bold text-foreground">
                  {translateName(settings.app.adminName)}
                </p>
                <p className="text-xs font-medium text-muted-foreground">
                  {language === "ta" ? t.app.hrManager : settings.app.adminRole}
                </p>
                {settings.app.adminEmail && (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {settings.app.adminEmail}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" />
                  <span>{t.nav.settings}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    signOut();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t.auth.signOut}</span>
                </button>
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>

      {/* Mobile Expandable Search Bar */}
      {mobileSearchOpen && (
        <div className="order-4 relative basis-full pt-1 md:hidden">
          <Search className="pointer-events-none absolute left-3 top-[calc(50%+2px)] h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder={t.topbar.searchGlobal}
            autoFocus
            className="h-11 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:border-[#3478F6] focus:outline-none focus:ring-2 focus:ring-[#3478F6]/20 transition-colors"
          />
          {searchFocused && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-14 z-50 rounded-lg border border-border bg-card p-1.5 shadow-sm">
              {searchResults.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onMouseDown={() => {
                    navigate(`/employees/${emp.id}`);
                    setSearchQuery("");
                    setMobileSearchOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left hover:bg-accent transition-colors"
                >
                  <EmployeeAvatar
                    name={emp.fullName}
                    photo={emp.photo}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {translateName(emp.fullName, emp.fullNameTa)}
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
      )}
    </header>
  );
});
Navbar.displayName = "Navbar";
