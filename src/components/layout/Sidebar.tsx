import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarCheck2,
  CalendarOff,
  Fingerprint,
  Home,
  IndianRupee,
  LayoutDashboard,
  Settings,
  Shirt,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { settingsService } from "@/services/settingsService";
import { cn } from "@/utils/cn";

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  mobileOpen,
  onCloseMobile,
}) => {
  const { language, t } = useLanguage();
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const handler = () => setSyncTick((v) => v + 1);
    window.addEventListener("vsg-storage-updated", handler);
    return () => window.removeEventListener("vsg-storage-updated", handler);
  }, []);

  void syncTick;
  const settings = settingsService.get();

  const navItems = [
    { to: "/", label: t.nav.overview, icon: LayoutDashboard, end: true },
    { to: "/employees", label: t.nav.employees, icon: Users },
    { to: "/attendance", label: t.nav.attendance, icon: CalendarCheck2 },
    { to: "/biometric", label: t.nav.biometric, icon: Fingerprint },
    { to: "/payroll", label: t.nav.payroll, icon: IndianRupee },
    { to: "/leave", label: t.nav.leave, icon: CalendarOff },
    { to: "/reports", label: t.nav.reports, icon: BarChart3 },
    { to: "/ai-settings", label: t.nav.aiSettings, icon: Sparkles },
    { to: "/settings", label: t.nav.settings, icon: Settings },
  ];

  const brandName =
    language === "ta" ? settings.company.nameTa : settings.company.name;

  const renderContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      {/* Brand Header */}
      <div className="flex h-20 items-center justify-between border-b px-4">
        <NavLink
          to="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className="flex items-center gap-3 overflow-hidden"
        >
          {settings.company.logo ? (
            <img
              src={settings.company.logo}
              alt={brandName}
              className="h-11 w-11 shrink-0 rounded-xl object-cover border"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Shirt className="h-6 w-6" />
            </div>
          )}
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-lg font-bold tracking-tight text-foreground">
                {brandName}
              </p>
              <p className="truncate text-xs font-medium text-muted-foreground">
                {t.app.subtitle}
              </p>
            </div>
          )}
        </NavLink>

        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t.app.close}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Modules */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={isMobile ? onCloseMobile : undefined}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[48px] items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-base font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                  collapsed && !isMobile && "justify-center px-2"
                )
              }
            >
              <Icon className="h-6 w-6 shrink-0" />
              {(!collapsed || isMobile) && (
                <span className="truncate">{item.label}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Quick Home + Demo Badge */}
      <div className="border-t p-3">
        <NavLink
          to="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className={cn(
            "flex min-h-[44px] items-center gap-3 rounded-xl bg-muted/70 px-3.5 py-2 text-sm font-semibold text-foreground hover:bg-muted transition-colors",
            collapsed && !isMobile && "justify-center px-2"
          )}
          title={t.app.home}
        >
          <Home className="h-5 w-5 shrink-0 text-primary" />
          {(!collapsed || isMobile) && <span>{t.app.home}</span>}
        </NavLink>
        {(!collapsed || isMobile) && (
          <p className="mt-2.5 px-2 text-xs text-muted-foreground">
            {t.app.demoMode}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 border-r bg-card transition-all duration-200 no-print",
          collapsed ? "lg:w-20" : "lg:w-72"
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r bg-card shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
