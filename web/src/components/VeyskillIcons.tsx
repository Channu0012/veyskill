"use client";

import { useId } from "react";

interface VeyskillIconProps {
  className?: string;
}

/**
 * Custom duotone-prismatic SVG icons crafted specifically for Veyskill.
 * Uses unique gradient IDs via React useId() so multiple renders stay crisp.
 */

export function VeyskillEngineIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect x="3" y="4" width="18" height="5.5" rx="2" fill={`url(#${id}-g)`} fillOpacity="0.16" stroke={`url(#${id}-g)`} strokeWidth="1.6" />
      <rect x="3" y="12.5" width="11.5" height="7.5" rx="2" fill="#4F46E5" fillOpacity="0.1" stroke="#4F46E5" strokeWidth="1.6" />
      <path d="M17.5 13.5L21 16.25L17.5 19V13.5Z" fill="#0D9488" stroke="#0D9488" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function VeyskillAiPrismIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0EA597" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5L14.65 9.35L21.5 12L14.65 14.65L12 21.5L9.35 14.65L2.5 12L9.35 9.35L12 2.5Z"
        fill={`url(#${id}-g)`}
        fillOpacity="0.18"
        stroke={`url(#${id}-g)`}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.2" fill={`url(#${id}-g)`} />
      <circle cx="19" cy="5" r="1.2" fill="#0EA597" />
    </svg>
  );
}

export function VeyskillFlowLensIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="2" y1="12" x2="22" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="8.5" fill={`url(#${id}-g)`} fillOpacity="0.1" stroke={`url(#${id}-g)`} strokeWidth="1.6" strokeDasharray="36 6" />
      <circle cx="12" cy="12" r="4.8" fill="#FFFFFF" fillOpacity="0.7" stroke="#4F46E5" strokeWidth="1.4" />
      <path d="M10.8 10L14.2 12L10.8 14V10Z" fill="#0D9488" />
    </svg>
  );
}

export function VeyskillCredentialCrestIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.75L19.25 5.6V11.6C19.25 16.35 16.15 20.15 12 21.5C7.85 20.15 4.75 16.35 4.75 11.6V5.6L12 2.75Z"
        fill={`url(#${id}-g)`}
        fillOpacity="0.15"
        stroke={`url(#${id}-g)`}
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M8.8 12.1L11.05 14.35L15.4 9.75"
        stroke="#0D9488"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VeyskillPlayOrbIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect x="2.75" y="4.5" width="18.5" height="15" rx="4" fill={`url(#${id}-g)`} fillOpacity="0.14" stroke={`url(#${id}-g)`} strokeWidth="1.6" />
      <path d="M10.2 9.2L15.4 12L10.2 14.8V9.2Z" fill={`url(#${id}-g)`} stroke={`url(#${id}-g)`} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function VeyskillSplitTimelineIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="2" y1="4" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect x="3" y="4.5" width="18" height="3.8" rx="1.6" fill="#4F46E5" fillOpacity="0.18" stroke="#4F46E5" strokeWidth="1.5" />
      <rect x="3" y="10.5" width="8" height="3.8" rx="1.6" fill="#0D9488" fillOpacity="0.2" stroke="#0D9488" strokeWidth="1.5" />
      <rect x="13" y="10.5" width="8" height="3.8" rx="1.6" fill="#4F46E5" fillOpacity="0.14" stroke="#4F46E5" strokeWidth="1.5" />
      <rect x="3" y="16.5" width="13" height="3.8" rx="1.6" fill={`url(#${id}-g)`} fillOpacity="0.16" stroke={`url(#${id}-g)`} strokeWidth="1.5" />
    </svg>
  );
}

export function VeyskillQuizNodeIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="4.5" fill={`url(#${id}-g)`} fillOpacity="0.12" stroke={`url(#${id}-g)`} strokeWidth="1.6" />
      <path d="M8.5 9.5H15.5M8.5 13.5H12.5" stroke="#4F46E5" strokeWidth="1.65" strokeLinecap="round" />
      <circle cx="16" cy="14.5" r="2.2" fill="#0D9488" />
    </svg>
  );
}

export function VeyskillEnterpriseIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="2" y1="4" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path d="M12 3L20.5 7.5L12 12L3.5 7.5L12 3Z" fill={`url(#${id}-g)`} fillOpacity="0.22" stroke={`url(#${id}-g)`} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M3.5 12L12 16.5L20.5 12" stroke="#4F46E5" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3.5 16.5L12 21L20.5 16.5" stroke="#0D9488" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function VeyskillCompassIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="9" fill={`url(#${id}-g)`} fillOpacity="0.12" stroke={`url(#${id}-g)`} strokeWidth="1.6" />
      <path d="M14.9 9.1L13.3 13.3L9.1 14.9L10.7 10.7L14.9 9.1Z" fill={`url(#${id}-g)`} stroke={`url(#${id}-g)`} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function VeyskillSparkIcon({ className = "w-5 h-5" }: VeyskillIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="5" y1="2" x2="19" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path
        d="M13.2 2.75L5.75 13.25H11.5L10.8 21.25L18.25 10.75H12.5L13.2 2.75Z"
        fill={`url(#${id}-g)`}
        fillOpacity="0.2"
        stroke={`url(#${id}-g)`}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface VeyskillSearchLensIconProps extends VeyskillIconProps {
  active?: boolean;
}

export function VeyskillSearchLensIcon({
  className = "w-5 h-5",
  active = false,
}: VeyskillSearchLensIconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-lens`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor={active ? "#4F46E5" : "#475569"} />
          <stop offset="1" stopColor={active ? "#0D9488" : "#64748B"} />
        </linearGradient>
        <radialGradient id={`${id}-fill`} cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor={active ? "#6366F1" : "#94A3B8"} stopOpacity={active ? "0.24" : "0.14"} />
          <stop offset="100%" stopColor={active ? "#0D9488" : "#CBD5E1"} stopOpacity={active ? "0.08" : "0.04"} />
        </radialGradient>
      </defs>
      <circle
        cx="10.75"
        cy="10.75"
        r="6.75"
        fill={`url(#${id}-fill)`}
        stroke={`url(#${id}-lens)`}
        strokeWidth={active ? "2" : "1.85"}
      />
      <path
        d="M7.6 9.35C8.1 7.9 9.25 6.95 10.75 6.75"
        stroke={active ? "#4F46E5" : "#94A3B8"}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity={active ? "0.85" : "0.65"}
      />
      <path
        d="M15.85 15.85L20.25 20.25"
        stroke={`url(#${id}-lens)`}
        strokeWidth={active ? "2.35" : "2.1"}
        strokeLinecap="round"
      />
      <circle
        cx="17.25"
        cy="5.1"
        r={active ? "1.15" : "0"}
        fill="#0D9488"
        opacity={active ? "1" : "0"}
      />
    </svg>
  );
}
