import React from "react";
import { cn } from "@/utils/cn";

interface BrandLogoProps {
  customLogoUrl?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Custom crisp vector brand mark for VS GARMENTS:
 * Tailored apparel shield/badge with stylized hanger-collar + "VS" stitch emblem.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  customLogoUrl,
  size = "md",
  className,
}) => {
  const dimClass = {
    sm: "h-9 w-9",
    md: "h-11 w-11",
    lg: "h-14 w-14",
  }[size];

  const pxDim = { sm: 36, md: 44, lg: 56 }[size];

  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="VS Garments Logo"
        width={pxDim}
        height={pxDim}
        decoding="async"
        className={cn(
          "shrink-0 rounded-lg border border-border object-cover",
          dimClass,
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-lg bg-[#3478F6] text-white",
        dimClass,
        className
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[72%] w-[72%]"
      >
        {/* Tailored Hanger Hook & Collar Arc */}
        <path
          d="M24 7C24 5.34315 25.3431 4 27 4C28.6569 4 30 5.34315 30 7C30 8.30622 29.1652 9.41746 28 9.82929V11.5L40.5 18.5C41.4 19 41.05 20.5 40 20.5H8C6.95 20.5 6.6 19 7.5 18.5L24 9.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Crisp Garment Tag Frame / Stitch Line */}
        <rect
          x="9"
          y="23"
          width="30"
          height="19"
          rx="4"
          fill="white"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="2.2"
        />
        {/* Monogram "VS" */}
        <path
          d="M14.5 28L18.5 37L22.5 28"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M33.2 29.3C32.4 28.4 31.1 28 29.7 28C27.6 28 26.2 29.1 26.2 30.5C26.2 32 27.6 32.5 29.8 32.9C32 33.3 33.5 33.9 33.5 35.5C33.5 37.1 31.9 38 29.7 38C28 38 26.6 37.4 25.8 36.4"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
