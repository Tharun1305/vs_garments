import React from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
}) => {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold leading-snug tracking-tight text-foreground break-words sm:text-xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground break-words sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
};
