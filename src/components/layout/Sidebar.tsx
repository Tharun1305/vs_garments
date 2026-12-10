import React, { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarCheck2,
  CalendarOff,
  Fingerprint,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Receipt,
  Settings,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/hooks/useLanguage";
import { settingsService } from "@/services/settingsService";
import { STORAGE_KEYS } from "@/services/storageService";
import { cn } from "@/utils/cn";

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  end?: boolean;
  badge?: number;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  collapsed,
  mobileOpen,
  onCloseMobile,
}) => {
  const { language, t } = useLanguage();
  const { signOut } = useAuth();
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const handler = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === STORAGE_KEYS.SETTINGS) {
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

  const navGroups: NavGroup[] = [
    {
      label: t.nav.groupCore,
      items: [
        { to: "/", label: t.nav.overview, icon: LayoutDashboard, end: true },
        { to: "/employees", label: t.nav.employees, icon: Users },
        { to: "/attendance", label: t.nav.attendance, icon: CalendarCheck2 },
        { to: "/payroll", label: t.nav.payroll, icon: IndianRupee },
        { to: "/leaves", label: t.nav.leaves, icon: CalendarOff },
      ],
    },
    {
      label: t.nav.groupOperations,
      items: [
        { to: "/biometric", label: t.nav.biometric, icon: Fingerprint },
        { to: "/gst-invoice", label: t.nav.gstInvoice, icon: Receipt },
      ],
    },
    {
      label: t.nav.groupManagement,
      items: [
        { to: "/reports", label: t.nav.reports, icon: BarChart3 },
        { to: "/settings", label: t.nav.settings, icon: Settings },
      ],
    },
  ];

  const brandName =
    language === "ta" ? settings.company.nameTa : settings.company.name;

  const renderContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-sidebar text-foreground">
      {/* Brand Header */}
      <div className="flex h-[53px] shrink-0 items-center justify-between border-b border-border px-4">
        <NavLink
          to="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className="flex items-center gap-3 overflow-hidden"
        >
          <BrandLogo customLogoUrl={settings.company.logo} size="sm" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="break-words text-[15px] font-bold leading-snug tracking-tight text-foreground">
                {brandName}
              </p>
              <p className="break-words text-[11px] font-medium leading-snug text-muted-foreground">
                {t.app.subtitle}
              </p>
            </div>
          )}
        </NavLink>

        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            aria-label={t.app.close}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Grouped Navigation Modules */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed || isMobile ? (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
            ) : (
              <div className="mx-3 my-2 h-px bg-border" />
            )}

            {group.items.map((item) => {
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
                      "group relative flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                      isActive
                        ? "bg-[#3478F6] text-white"
                        : "text-foreground/80 hover:bg-accent hover:text-foreground",
                      collapsed && !isMobile && "justify-center px-2"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          isActive
                            ? "text-white"
                            : "text-muted-foreground group-hover:text-foreground"
                        )}
                      />
                      {(!collapsed || isMobile) && (
                        <span className="flex-1 break-words leading-snug">
                          {item.label}
                        </span>
                      )}
                      {(!collapsed || isMobile) && item.badge !== undefined && (
                        <span
                          className={cn(
                            "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                            isActive
                              ? "bg-white/25 text-white"
                              : "bg-muted text-foreground"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sign Out Footer */}
      <div className="shrink-0 border-t border-border p-3">
        <button
          type="button"
          onClick={() => {
            if (isMobile) onCloseMobile();
            signOut();
          }}
          title={collapsed && !isMobile ? t.auth.signOut : undefined}
          className={cn(
            "flex min-h-[40px] w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer",
            collapsed && !isMobile && "justify-center px-2"
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>{t.auth.signOut}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed-Width Solid Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-border bg-sidebar transition-all duration-200 no-print overflow-hidden",
          collapsed ? "lg:w-[76px]" : "lg:w-[256px]"
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-[264px] max-w-[85vw] flex-col border-r border-border bg-sidebar shadow-sm overflow-hidden">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
});
Sidebar.displayName = "Sidebar";
