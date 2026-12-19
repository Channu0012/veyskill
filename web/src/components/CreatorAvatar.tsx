"use client";

import { useState } from "react";

interface CreatorAvatarProps {
  name: string;
  avatarUrl?: string;
  initials?: string;
  accentColor?: string;
  sizeClass?: string;
}

function deriveInitials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s,&+/]+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || "YT";
}

export function CreatorAvatar({
  name,
  avatarUrl,
  initials,
  accentColor = "#4F46E5",
  sizeClass = "h-11 w-11",
}: CreatorAvatarProps) {
  const [failed, setFailed] = useState(false);
  const resolvedInitials = initials ?? deriveInitials(name);

  if (avatarUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        width={44}
        height={44}
        loading="eager"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover ring-1 ring-slate-200 bg-slate-100 shrink-0`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full text-white font-display font-bold text-sm inline-flex items-center justify-center shrink-0 shadow-xs`}
      style={{ backgroundColor: accentColor }}
      aria-label={name}
    >
      {resolvedInitials}
    </span>
  );
}
