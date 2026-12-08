import React from "react";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";

export const LoadingSpinner: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useLanguage();
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span className="text-base font-medium">{label || t.app.loading}</span>
    </div>
  );
};

