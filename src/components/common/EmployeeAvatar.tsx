import React from "react";
import { cn } from "@/utils/cn";

const AVATAR_TONES = [
  "bg-muted text-foreground border border-border",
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

  const pxSize = { sm: 36, md: 44, lg: 80 }[size];

  if (photo) {
    return (
      <img
        src={photo}
        alt={name}
        width={pxSize}
        height={pxSize}
        loading="lazy"
        decoding="async"
        className={cn(
          "rounded-full object-cover border border-border shrink-0",
          sizeClass,
          className
        )}
      />
    );
  }

  const colorClass = AVATAR_TONES[0];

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

