import React, { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";

export const MainLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((c) => !c);
  }, []);

  const handleOpenMobileMenu = useCallback(() => {
    setMobileOpen(true);
  }, []);

  const handleCloseMobileMenu = useCallback(() => {
    setMobileOpen(false);
  }, []);

  return (
    <div className="flex min-h-[100dvh] w-full overflow-x-clip bg-background text-foreground print:block print:min-h-0 print:overflow-visible print:bg-white">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={handleCloseMobileMenu}
      />

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <Navbar
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          onOpenMobileMenu={handleOpenMobileMenu}
        />

        <main className="min-w-0 w-full flex-1 p-3 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 sm:pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-5 lg:p-6 print:p-0">
          <div
            key={location.pathname}
            className="mx-auto w-full min-w-0 max-w-[1440px] animate-page-in print:max-w-none"
          >
            <Outlet />
          </div>
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
};
