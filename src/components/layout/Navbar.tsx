import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import * as Popover from "@radix-ui/react-popover";
import {
  Bell,
  ChevronRight,
  Home,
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
    if (p.startsWith("/reports"))
      return { title: t.nav.reports, parent: null };
    if (p.startsWith("/ai-settings"))
      return { title: t.nav.aiSettings, parent: null };
    if (p.startsWith("/settings"))
      return { title: t.nav.settings, parent: null };
    return { title: t.nav.overview, parent: null };
  }, [location.pathname, t]);

  return (
    <header className="sticky top-0 z-30 flex min-h-[68px] flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-2.5 sm:px-6 no-print">
      {/* Left: Menu + Home + Breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-10 w-10 items-center justify-center rounded-lg border bg-background text-foreground hover:bg-muted transition-colors lg:hidden"
          aria-label={t.topbar.openMenu}
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden h-10 w-10 items-center justify-center rounded-lg border bg-background text-foreground hover:bg-muted transition-colors lg:flex"
          aria-label={t.topbar.collapseSidebar}
          title={t.topbar.collapseSidebar}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <Link
          to="/"
          className="flex h-10 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          title={t.app.home}
        >
          <Home className="h-4 w-4 text-primary" />
          <span className="hidden sm:inline">{t.app.home}</span>
        </Link>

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
          <p className="truncate text-[15px] font-semibold text-foreground sm:text-base">
            {routeInfo.title}
          </p>
        </div>
      </div>

      {/* Right: Search + Language + Theme + Notifications + Profile */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative hidden md:block w-60 xl:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder={t.topbar.searchGlobal}
            className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
          {searchFocused && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-50 rounded-xl border bg-popover p-1.5 shadow-lg">
              {searchResults.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onMouseDown={() => {
                    navigate(`/employees/${emp.id}`);
                    setSearchQuery("");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-muted transition-colors"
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

        {/* Language Segmented Toggle */}
        <div
          className="inline-flex h-10 items-center rounded-lg border bg-muted/60 p-1"
          role="group"
          aria-label={t.topbar.language}
        >
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={cn(
              "h-8 rounded-md px-2.5 text-sm font-semibold transition-all duration-150",
              language === "en"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("ta")}
            className={cn(
              "h-8 rounded-md px-2.5 text-sm font-semibold transition-all duration-150",
              language === "ta"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            தமிழ்
          </button>
        </div>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-10 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          aria-label={
            theme === "light" ? t.topbar.darkMode : t.topbar.lightMode
          }
          title={theme === "light" ? t.topbar.darkMode : t.topbar.lightMode}
        >
          {theme === "light" ? (
            <>
              <Moon className="h-4 w-4 text-slate-700" />
              <span className="hidden xl:inline">{t.topbar.darkMode}</span>
            </>
          ) : (
            <>
              <Sun className="h-4 w-4 text-amber-400" />
              <span className="hidden xl:inline">{t.topbar.lightMode}</span>
            </>
          )}
        </button>

        {/* Notifications */}
        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border bg-background text-foreground hover:bg-muted transition-colors"
              aria-label={t.topbar.notifications}
              title={t.topbar.notifications}
            >
              <Bell className="h-4 w-4" />
              {notifications.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold text-destructive-foreground">
                  {notifications.length}
                </span>
              )}
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={8}
              className="z-50 w-80 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
            >
              <h4 className="mb-3 text-sm font-bold">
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
                      className="block rounded-lg border bg-background p-3 text-sm font-medium hover:bg-muted transition-colors"
                    >
                      {item.text}
                    </Link>
                  ))}
                </div>
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        {/* Admin Profile */}
        <Link
          to="/settings"
          className="flex h-10 items-center gap-2 rounded-lg border bg-background px-2.5 hover:bg-muted transition-colors"
          title={t.topbar.profile}
        >
          <UserCircle2 className="h-5 w-5 text-primary shrink-0" />
          <div className="hidden sm:block text-left leading-tight">
            <p className="text-sm font-semibold text-foreground">
              {settings.app.adminName}
            </p>
            <p className="text-[11px] font-medium text-primary">
              {t.app.adminOnlyBadge}
            </p>
          </div>
        </Link>
      </div>
    </header>
  );
};
