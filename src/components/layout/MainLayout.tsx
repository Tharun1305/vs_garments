import React, { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";
import { useLanguage } from "@/hooks/useLanguage";

export const MainLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { t } = useLanguage();

  return (
    <div className="ambient-canvas flex min-h-screen w-full text-foreground">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        <main className="flex-1 p-3 sm:p-5 lg:p-6">
          <div key={location.pathname} className="mx-auto max-w-[1440px] animate-page-in">
            <Outlet />
          </div>
        </main>

        <footer className="mx-3 mb-3 sm:mx-5 lg:mx-6 rounded-2xl glass-panel px-6 py-3 text-center text-xs text-muted-foreground no-print">
          <span className="font-semibold text-foreground">{t.app.name}</span> —{" "}
          {t.app.tagline} • {t.app.demoNotice}
        </footer>
      </div>
    </div>
  );
};
