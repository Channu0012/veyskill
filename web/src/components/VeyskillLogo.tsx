import React from "react";

interface VeyskillLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
}

export function VeyskillLogo({
  size = "md",
  showWordmark = true,
  className = "",
}: VeyskillLogoProps) {
  const markSize = size === "lg" ? 40 : size === "sm" ? 26 : 32;
  const textSize =
    size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-[21px]";

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="veyskill-indigo" x1="7" y1="6" x2="21" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#4338CA" />
          </linearGradient>
          <linearGradient id="veyskill-teal" x1="33" y1="6" x2="19" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>
        <path
          d="M9.5 8.5L18.7 31.5"
          stroke="url(#veyskill-indigo)"
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        <path
          d="M30.5 8.5L21.3 31.5"
          stroke="url(#veyskill-teal)"
          strokeWidth="6.4"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-tight leading-none ${textSize}`}
        >
          <span className="text-[#0B1220]">Vey</span>
          <span className="text-[#0EA597]">skill</span>
        </span>
      )}
    </span>
  );
}
