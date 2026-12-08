import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarCheck2,
  CalendarOff,
  Fingerprint,
  IndianRupee,
  LayoutDashboard,
  Settings,
  Shirt,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { leaveService } from "@/services/leaveService";
import { settingsService } from "@/services/settingsService";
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
  const pendingLeavesCount = leaveService.getPendingCount();

  const navGroups: NavGroup[] = [
    {
      label: t.nav.groupCore,
      items: [
        { to: "/", label: t.nav.overview, icon: LayoutDashboard, end: true },
        { to: "/employees", label: t.nav.employees, icon: Users },
        { to: "/attendance", label: t.nav.attendance, icon: CalendarCheck2 },
        { to: "/payroll", label: t.nav.payroll, icon: IndianRupee },
        {
          to: "/leaves",
          label: t.nav.leaves,
          icon: CalendarOff,
          badge: pendingLeavesCount > 0 ? pendingLeavesCount : undefined,
        },
      ],
    },
    {
      label: t.nav.groupOperations,
      items: [
        { to: "/biometric", label: t.nav.biometric, icon: Fingerprint },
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
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-border/50 px-4">
        <NavLink
          to="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className="flex items-center gap-3 overflow-hidden group"
        >
          {settings.company.logo ? (
            <img
              src={settings.company.logo}
              alt={brandName}
              className="h-10 w-10 shrink-0 rounded-xl object-cover border border-white/50 shadow-md"
            />
          ) : (
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-blue-600/25 transition-transform duration-200 group-hover:scale-105">
              <Shirt className="h-5 w-5" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 bg-emerald-400" />
            </div>
          )}
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-[15px] font-extrabold tracking-tight bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-blue-200 bg-clip-text text-transparent">
                {brandName}
              </p>
              <p className="truncate text-[11px] font-medium text-muted-foreground">
                {t.app.tagline}
              </p>
            </div>
          )}
        </NavLink>

        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-xl p-2 text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors"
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
            {(!collapsed || isMobile) ? (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/75">
                {group.label}
              </p>
            ) : (
              <div className="mx-3 my-2 h-px bg-border/60" />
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
                      "group relative flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200",
                      isActive
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-500 dark:to-violet-600 text-white shadow-md shadow-blue-600/20 dark:shadow-blue-500/20"
                        : "text-foreground/80 hover:bg-white/75 dark:hover:bg-white/[0.06] hover:text-foreground",
                      collapsed && !isMobile && "justify-center px-2"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:scale-105",
                          isActive
                            ? "text-white"
                            : "text-muted-foreground group-hover:text-primary"
                        )}
                      />
                      {(!collapsed || isMobile) && (
                        <span className="flex-1 truncate">{item.label}</span>
                      )}
                      {(!collapsed || isMobile) && item.badge !== undefined && (
                        <span
                          className={cn(
                            "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                            isActive
                              ? "bg-white/25 text-white"
                              : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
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

      {/* Bottom Brand Tagline Card */}
      {(!collapsed || isMobile) && (
        <div className="shrink-0 p-3 pt-0">
          <div className="rounded-2xl border border-blue-200/60 dark:border-blue-400/15 bg-gradient-to-br from-blue-500/10 via-indigo-500/10 to-violet-500/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.app.name}</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
              {t.app.tagline}
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Fixed-Width Floating Glass Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-3 lg:h-[calc(100vh-1.5rem)] lg:ml-3 lg:my-3 lg:rounded-3xl glass-panel transition-all duration-300 no-print overflow-hidden",
          collapsed ? "lg:w-[80px]" : "lg:w-[264px]"
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Glass Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 m-2 flex w-[264px] max-w-[85vw] flex-col rounded-3xl glass-panel shadow-2xl overflow-hidden">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
