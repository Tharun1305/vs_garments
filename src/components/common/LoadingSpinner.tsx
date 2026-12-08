import React from "react";
import { useLanguage } from "@/hooks/useLanguage";

export const LoadingSpinner: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-500/30 to-violet-500/30 blur-md animate-pulse" />
        <span className="h-10 w-10 rounded-full border-2 border-blue-500/20 border-t-blue-600 dark:border-t-blue-400 animate-spin" />
      </div>
      <span className="text-sm font-medium tracking-wide">
        {label || t.app.loading}
      </span>
    </div>
  );
};
