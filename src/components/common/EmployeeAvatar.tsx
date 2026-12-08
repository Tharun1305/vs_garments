import React from "react";
import { cn } from "@/utils/cn";

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

export const EmployeeAvatar: React.FC<{
  name: string;
  photo?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}> = ({ name, photo, size = "md", className }) => {
  const sizeClass = {
    sm: "h-9 w-9 text-sm",
    md: "h-11 w-11 text-base",
    lg: "h-20 w-20 text-2xl",
  }[size];

  if (photo) {
    return (
      <img
        src={photo}
        alt={name}
        className={cn(
          "rounded-full object-cover border border-border shrink-0",
          sizeClass,
          className
        )}
      />
    );
  }

  const hash = name
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const colorClass = AVATAR_COLORS[hash % AVATAR_COLORS.length];

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-full font-bold shrink-0 select-none",
        sizeClass,
        colorClass,
        className
      )}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
};

