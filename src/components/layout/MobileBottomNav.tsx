import React from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarCheck2,
  LayoutDashboard,
  Users,
} from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/utils/cn";

export const MobileBottomNav: React.FC = React.memo(() => {
  const { t } = useLanguage();

  const items = [
    { to: "/", label: t.nav.overview, icon: LayoutDashboard, end: true },
    { to: "/employees", label: t.nav.employees, icon: Users },
    { to: "/attendance", label: t.nav.attendance, icon: CalendarCheck2 },
    { to: "/reports", label: t.nav.reports, icon: BarChart3 },
  ];

  return (
    <nav
      aria-label={t.nav.menu}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card md:hidden no-print"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="grid grid-cols-4 items-stretch gap-1 px-1.5 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[9.5px] min-[390px]:text-[10px] font-semibold leading-tight transition-colors",
                  isActive
                    ? "bg-[#3478F6] text-white"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="max-w-full break-words text-center line-clamp-1">
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
});
MobileBottomNav.displayName = "MobileBottomNav";
