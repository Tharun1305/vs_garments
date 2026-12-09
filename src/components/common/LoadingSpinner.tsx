import React from "react";
import { useLanguage } from "@/hooks/useLanguage";

export const LoadingSpinner: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
      <div className="flex h-10 w-10 items-center justify-center">
        <span className="h-8 w-8 rounded-full border-2 border-border border-t-[#3478F6] animate-spin" />
      </div>
      <span className="text-sm font-medium tracking-wide">
        {label || t.app.loading}
      </span>
    </div>
  );
};
