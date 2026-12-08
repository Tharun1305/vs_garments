import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarCheck2,
  Fingerprint,
  Home,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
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
    { to: "/reports", label: t.nav.reports, icon: BarChart3 },
    { to: "/ai-settings", label: t.nav.aiSettings, icon: Sparkles },
    { to: "/settings", label: t.nav.settings, icon: Settings },
  ];

  const brandName =
    language === "ta" ? settings.company.nameTa : settings.company.name;

  const renderContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      {/* Brand Header */}
      <div className="flex h-[68px] items-center justify-between border-b px-4">
        <NavLink
          to="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className="flex items-center gap-3 overflow-hidden"
        >
          <BrandLogo customLogoUrl={settings.company.logo} size="md" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-[16px] font-bold tracking-tight text-foreground">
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
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t.app.close}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Modules */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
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
                  "group flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition-all duration-150",
                  isActive
                    ? "bg-blue-50 text-blue-700 font-semibold border border-blue-200/80 shadow-2xs dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70"
                    : "border border-transparent text-foreground/75 hover:bg-muted hover:text-foreground",
                  collapsed && !isMobile && "justify-center px-2"
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {(!collapsed || isMobile) && (
                <span className="truncate">{item.label}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Quick Home + Admin Badge */}
      <div className="border-t p-3 space-y-2">
        <NavLink
          to="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className={cn(
            "flex min-h-[40px] items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors",
            collapsed && !isMobile && "justify-center px-2"
          )}
          title={t.app.home}
        >
          <Home className="h-4 w-4 shrink-0 text-primary" />
          {(!collapsed || isMobile) && <span>{t.app.home}</span>}
        </NavLink>
        {(!collapsed || isMobile) && (
          <div className="flex items-center gap-1.5 px-2 text-xs font-semibold text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{t.app.adminOnlyBadge}</span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Fixed / Sticky Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r bg-card transition-all duration-200 no-print",
          collapsed ? "lg:w-[76px]" : "lg:w-64"
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r bg-card shadow-xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
